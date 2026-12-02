/** The simulation tick: one step of the whole economy.
 *
 * Production, consumption and pricing for every good, foreign market drift,
 * asset random walks, tax and wages, loan interest, caravan arrivals, contract
 * settlement, random events, and the in-game day roll. Kept in its own module
 * because it is by far the largest single transition in the game. */

import { guildProductionBonus, hallOutputBonus } from "./guildPerks";
import { ASSETS } from "./assets";
import { DECISION_TEMPLATES } from "./decisions";
import { DIFFICULTIES } from "./difficulty";
import { GOODS, GOODS_BY_ID } from "./goods";
import { demandPriceMultiplier, demandSupplyDelta, rollDemandCycle } from "./demandCycles";
import { doctrineModifiers } from "./doctrines";
import { houseSupplyDelta, rollActivity } from "./tradingHouses";
import { RIVAL_TRADERS_BY_ID, rivalSupplyDelta, rollRivalActivity } from "./rivals";
import {
  BOUNTY_SPAWN_CHANCE,
  BOUNTY_MAX_ACTIVE,
  BOUNTY_DURATION_TICKS,
  BOUNTY_REWARD_BONUS,
  generateBountyId,
} from "./bounties";
import { generateDailyQuotas } from "./productionQuotas";
import {
  CRISIS_CHANCE,
  CRISIS_TEMPLATES_BY_ID,
  CRISIS_WARNING_DAYS,
  crisisAffectedGoodIds,
  crisisSupplyLoss,
  rollCrisisTemplate,
} from "./crises";
import { EVENT_TEMPLATES } from "./events";
import { applyLoanDue } from "./loanDue";
import { layoutHappinessBonus } from "./townLayout";
import { todayKey, weeklyThemeForDate, weeklyThemeMultiplier } from "./weeklyTheme";
import { MENTOR_DONE } from "./mentor";
import { makeMerchantOffer, MERCHANT_CHANCE, merchantMayAppear } from "./merchantOffer";
import { MINI_QUEST_TEMPLATES } from "./miniQuests";
import {
  propertyHappinessBonus,
  propertyPassiveIncomePerTick,
  propertyProductionMultiplier,
} from "./properties";
import { perkProductionBonus, perkTaxHappinessRelief } from "./prestigePerks";
import { researchMultiplier } from "./research";
import { rollRivalTraderOffer } from "./rivalTrader";
import { SEASONAL_EVENT_TEMPLATES, SEASONAL_EVENT_TEMPLATES_BY_ID } from "./seasonalEvents";
import {
  FLASH_DEAL_CHANCE,
  FLASH_DEAL_DURATION_TICKS,
  FlashDealDirection,
  flashDealMultiplier,
} from "./flashDeals";
import { seasonFromTick, seasonProductionMultiplier } from "./seasons";
import { afterSpoilage, moneySupplyPressure, workerWagePerTick } from "./realism";
import { WORKER_PRODUCTION_BONUS_PER_WORKER } from "./workers";
import { effectiveDifficultyConfig } from "./ngPlusModifiers";
import { TOWNS, TOWNS_BY_ID } from "./towns";
import { UPGRADES_BY_ID } from "./upgrades";
import { rollVillagerRequest } from "./villagerRequests";
import { eventFields } from "../i18n/t";
import { formatCompactNumber as formatNumberUtil } from "../utils/formatNumber";
import { BulkContract, Caravan, EconomyEvent, EconomyState, ForwardContract, GoodId } from "./types";
import {
  ANGRY_CASH_PENALTY,
  ANGRY_EVENT_CHANCE,
  ANGRY_THRESHOLD,
  ASSET_MAX_FACTOR,
  ASSET_MIN_FACTOR,
  ASSET_SPIKE_CHANCE,
  ASSET_SPIKE_MULT,
  CARAVAN_RAID_CHANCE,
  CARAVAN_RAID_LOSS_MAX,
  CARAVAN_RAID_LOSS_MIN,
  CONTENT_BONUS_FACTOR,
  CONTENT_CASH_BONUS,
  CONTENT_EVENT_CHANCE,
  CONTENT_THRESHOLD,
  DEBT_HAPPINESS_DRAG,
  DECISION_EVENT_CHANCE,
  DEMAND_PRESSURE_DECAY,
  DEMAND_PRESSURE_MAX,
  EFFICIENCY_MAX,
  EFFICIENCY_MIN,
  EVENT_LOG_CAP,
  FOREIGN_NOISE,
  FOREIGN_SUPPLY_REVERSION,
  HAPPINESS_EASE,
  HAPPINESS_TARGET_SLOPE,
  HISTORY_LEN,
  INFLATION_INDEX_FLOOR,
  INFLATION_NOISE,
  INFLATION_REVERSION_RATE,
  INPUT_COST_PASS_THROUGH,
  LOST_TREASURE_CHANCE,
  LOST_TREASURE_MIN_AMOUNT,
  LOST_TREASURE_PCT_OF_CASH,
  LOST_TREASURE_MAX_PER_RANK,
  MAX_PRICE_STEP_PCT,
  MINI_QUEST_CHANCE,
  QUOTA_BANNER_MIN_BONUS,
  NEWBIE_GRACE_TICKS,
  MINI_QUEST_FIRST_DELAY_TICKS,
  PRESTIGE_PRODUCTION_BONUS_PER_LEVEL,
  PRICE_JITTER_PCT,
  PRODUCTION_BONUS_FACTOR,
  PRODUCTION_INFLATION_FACTOR,
  PRODUCTION_NOISE,
  PRODUCTION_PENALTY_FACTOR,
  RIVAL_OFFER_CHANCE,
  INTERRUPTION_COOLDOWN_TICKS,
  RIVAL_TOWN_GROWTH_JITTER,
  RIVAL_TOWN_GRACE_DAYS,
  RIVAL_TOWN_GROWTH_RATE,
  SEASONAL_EVENT_CHANCE,
  TICKS_PER_GAME_DAY,
  TOWN_RANK_PRODUCTION_BONUS_PER_RANK,
  VILLAGER_REQUEST_CHANCE,
} from "./constants";
import {
  clamp,
  computeNetWorth,
  estimateTaxIncomePerTick,
  gameDayFromTick,
  inputCostFactor,
  isGoodUnlocked,
  priceFromSupply,
  productionInputFactor,
  pushCapped,
  scaledGoalReward,
  scaledGoalTarget,
  supplyBounds,
} from "./formulas";

export function tick(state: EconomyState): EconomyState {
  // The speed boost is a real-world timer, not a tick count, so it must
  // expire here (checked on every interval firing, whether paused or not)
  // rather than depending on simulation ticks that stop while paused.
  if (state.speedBoostExpiresAt !== null && Date.now() >= state.speedBoostExpiresAt) {
    state = { ...state, speedBoostExpiresAt: null };
  }
  if (
    state.paused ||
    state.gameOver ||
    state.pendingDecision ||
    state.pendingRequest ||
    state.pendingRivalOffer
  )
    return state;
  const config = effectiveDifficultyConfig(DIFFICULTIES[state.difficulty], state.activeNgPlusModifiers);

  // Villager tax & happiness: happiness drifts toward a level set by the
  // current tax rate; unhappy villagers produce less (a real, lingering
  // supply shortage that pushes prices up through scarcity, plus a small
  // monetary-inflation drag) while happy ones produce a bit more and ease
  // inflation slightly. Computed before inflation so both structural
  // pressures below fold into one target.
  // An outstanding loan the size of the whole town's net worth weighs on
  // the villagers too, on top of whatever the tax rate is doing.
  const debtBurden = state.loan
    ? clamp(state.loan.remainingBalance / Math.max(computeNetWorth(state), 1), 0, 1)
    : 0;
  const taxHappinessDrag =
    state.taxRate * HAPPINESS_TARGET_SLOPE * (1 - perkTaxHappinessRelief(state.prestigePerks));
  const targetHappiness = clamp(
    100 -
      taxHappinessDrag -
      debtBurden * DEBT_HAPPINESS_DRAG +
      propertyHappinessBonus(state.ownedProperties) +
      layoutHappinessBonus(state),
    0,
    100
  );
  const happiness = clamp(state.happiness + (targetHappiness - state.happiness) * HAPPINESS_EASE, 0, 100);
  const productionPenalty = clamp((50 - happiness) / 50, 0, 1);
  const contentBonus = clamp((happiness - 70) / 30, 0, 1);
  const productionEfficiency = clamp(
    1 - productionPenalty * PRODUCTION_PENALTY_FACTOR + contentBonus * PRODUCTION_BONUS_FACTOR,
    EFFICIENCY_MIN,
    EFFICIENCY_MAX
  );

  // A pure random walk has no reason to stay near any particular level —
  // over enough ticks (a long session, or an offline catch-up) it drifts
  // to an extreme and, because inflationIndex compounds every tick, that
  // runs away into either a price collapse or a hyperinflation that
  // wasn't earned by anything the player did. Instead inflationRate
  // reverts toward a single target — the difficulty's baseline plus
  // whatever the tax/happiness situation is structurally doing to it
  // right now — so it wanders realistically around wherever policy has
  // it pointed, like a central bank target, rather than off a cliff.
  const inflationTarget = clamp(
    config.baseInflationDrift +
      productionPenalty * PRODUCTION_INFLATION_FACTOR -
      contentBonus * CONTENT_BONUS_FACTOR +
      // money in the treasury relative to what the town makes (see realism.ts)
      moneySupplyPressure(state),
    config.inflationMin,
    config.inflationMax
  );
  let inflationRate = clamp(
    state.inflationRate +
      (inflationTarget - state.inflationRate) * INFLATION_REVERSION_RATE +
      (Math.random() - 0.5) * INFLATION_NOISE,
    config.inflationMin,
    config.inflationMax
  );

  // Read once: the doctrine is fixed for the run, and half a dozen places
  // below need a number from it.
  const doctrineMods = doctrineModifiers(state.doctrine);

  // The season is a function of the clock, not a stored field — see
  // seasons.ts. Read once here so every good is produced in the same season
  // even on a tick that happens to straddle the turn of one.
  const season = seasonFromTick(state.tick);

  let nextId = state.nextId;
  const newEvents: EconomyEvent[] = [];
  const supplyShocks: Partial<Record<GoodId, number>> = {};

  const eventSeverity =
    config.eventSeverity * (1 - state.upgrades.townhall * UPGRADES_BY_ID.townhall.effectPerLevel);

  if (Math.random() < config.eventChance) {
    const template = EVENT_TEMPLATES[Math.floor(Math.random() * EVENT_TEMPLATES.length)];
    inflationRate = clamp(
      inflationRate + template.inflationDelta * eventSeverity,
      config.inflationMin,
      config.inflationMax
    );
    if (template.good && template.supplyShockPct) {
      supplyShocks[template.good] = template.supplyShockPct * eventSeverity;
    }
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, template.messageKey),
      tone: template.tone,
    });
  }

  // A broad disaster, announced before it lands. Scheduling it rather than
  // rolling it on the spot is the whole design: the days between the warning
  // and the strike are the player's to use — stockpile what is about to go
  // scarce, sell what is about to be dumped, insure the caravans on the road.
  let pendingCrisis = state.pendingCrisis;
  let crisisHappinessLoss = 0;
  if (pendingCrisis && state.tick + 1 >= pendingCrisis.strikesAtTick) {
    const template = CRISIS_TEMPLATES_BY_ID[pendingCrisis.templateId];
    if (template) {
      const fundReduction = state.upgrades.earthquakeFund * UPGRADES_BY_ID.earthquakeFund.effectPerLevel;
      const lossPct = crisisSupplyLoss(template, fundReduction);
      for (const goodId of crisisAffectedGoodIds(template)) {
        supplyShocks[goodId] = (supplyShocks[goodId] ?? 0) - lossPct;
      }
      crisisHappinessLoss = template.happinessLoss;
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, "msg.crisisStruck", {
          icon: template.icon,
          title: { key: template.titleKey },
          pct: Math.round(lossPct * 100),
        }),
        tone: "bad",
      });
    }
    pendingCrisis = null;
  }
  const settling = state.tick < NEWBIE_GRACE_TICKS;
  if (!pendingCrisis && !settling && Math.random() < CRISIS_CHANCE) {
    const template = rollCrisisTemplate(state.townRankIndex);
    pendingCrisis = {
      id: nextId,
      templateId: template.id,
      announcedAtTick: state.tick + 1,
      strikesAtTick: state.tick + 1 + CRISIS_WARNING_DAYS * TICKS_PER_GAME_DAY,
    };
    newEvents.push({
      id: nextId++,
      // tPlural just picks between a key and its `One` sibling before
      // resolving — replicated here so the *resolved* key (already the
      // right one for this count) is what gets saved for later
      // re-resolution, rather than needing eventFields to know about
      // pluralization too. Widened to `number` first: CRISIS_WARNING_DAYS
      // is a fixed constant (currently 2), so comparing its literal type to
      // 1 directly is a always-false comparison TS rightly flags — this
      // stays correct if that constant is ever changed to 1.
      ...eventFields(
        state.language,
        (CRISIS_WARNING_DAYS as number) === 1 ? "msg.crisisWarnedOne" : "msg.crisisWarned",
        {
          icon: template.icon,
          // The sign the town can actually see, and separately the thing it
          // portends — a fire cannot be scheduled, but dry winds can be felt.
          warning: { key: template.warningTitleKey },
          event: { key: template.titleKey },
          days: CRISIS_WARNING_DAYS,
        }
      ),
      tone: "bad",
    });
  }

  // One clock for all three blocking modals. Rolled independently they used
  // to cluster, and a cluster is what the player experiences as "these keep
  // coming" — answering one only to meet the next is worse than either on
  // its own. Whichever fires first stamps this, and the other two stay
  // quiet until the cooldown is up.
  let lastInterruptionTick = state.lastInterruptionTick;
  const interruptionReady = !settling && state.tick - lastInterruptionTick >= INTERRUPTION_COOLDOWN_TICKS;

  let pendingDecision: EconomyState["pendingDecision"] = state.pendingDecision;
  if (!pendingDecision && interruptionReady && Math.random() < DECISION_EVENT_CHANCE) {
    lastInterruptionTick = state.tick + 1;
    const template = DECISION_TEMPLATES[Math.floor(Math.random() * DECISION_TEMPLATES.length)];
    pendingDecision = { id: nextId, templateId: template.id, triggeredAtTick: state.tick + 1 };
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.decisionPending", { title: { key: template.titleKey } }),
      tone: "neutral",
    });
  }

  let pendingRequest: EconomyState["pendingRequest"] = state.pendingRequest;
  if (!pendingDecision && !pendingRequest && interruptionReady && Math.random() < VILLAGER_REQUEST_CHANCE) {
    lastInterruptionTick = state.tick + 1;
    const { goodId, qty } = rollVillagerRequest(state);
    pendingRequest = { id: nextId, goodId, qty, triggeredAtTick: state.tick + 1 };
    const good = GOODS_BY_ID[goodId];
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.villagerRequestPending", {
        qty,
        good: { key: good.nameKey },
      }),
      tone: "neutral",
    });
  }

  let pendingRivalOffer: EconomyState["pendingRivalOffer"] = state.pendingRivalOffer;
  if (
    !pendingDecision &&
    !pendingRequest &&
    !pendingRivalOffer &&
    interruptionReady &&
    Math.random() < RIVAL_OFFER_CHANCE
  ) {
    // null when the warehouse has nothing a wholesaler would come for, in
    // which case no trader calls at all — see rollRivalTraderOffer.
    const offer = rollRivalTraderOffer(state);
    if (offer) {
      lastInterruptionTick = state.tick + 1;
      const { goodId, qty, pricePerUnit } = offer;
      pendingRivalOffer = { id: nextId, goodId, qty, pricePerUnit, triggeredAtTick: state.tick + 1 };
      const good = GOODS_BY_ID[goodId];
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, "msg.rivalOfferPending", {
          qty,
          good: { key: good.nameKey },
        }),
        tone: "neutral",
      });
    }
  }

  // Mini quests run passively alongside everything else, so they don't
  // check pendingDecision/pendingRequest — only that none is already active.
  let activeMiniQuest: EconomyState["activeMiniQuest"] = state.activeMiniQuest;
  // Never while something else is asking for the player's attention (a
  // decision, a villager, a rival's offer, the tutorial), only after the
  // breather that follows the last one, and never the same one twice in a row.
  const nothingWaiting =
    !pendingDecision && !pendingRequest && !pendingRivalOffer && state.mentorStep >= MENTOR_DONE;
  const quietForQuest =
    nothingWaiting && state.tick + 1 >= (state.miniQuestCooldownTick ?? MINI_QUEST_FIRST_DELAY_TICKS);
  if (!activeMiniQuest && quietForQuest && Math.random() < MINI_QUEST_CHANCE) {
    const candidates = MINI_QUEST_TEMPLATES.filter(
      (tpl) => (!tpl.requiresTrade || state.tradeUnlocked) && tpl.id !== state.lastMiniQuestId
    );
    if (candidates.length > 0) {
      const template = candidates[Math.floor(Math.random() * candidates.length)];
      activeMiniQuest = {
        id: nextId,
        templateId: template.id,
        target: scaledGoalTarget(template.target, state.townRankIndex),
        reward: scaledGoalReward(template.reward, state.townRankIndex),
        triggeredAtTick: state.tick + 1,
        expiresAtTick: state.tick + 1 + template.durationTicks,
        baseline: template.metric(state.dailyProgress),
      };
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, "msg.miniQuestPending", {
          icon: template.icon,
          title: { key: template.titleKey },
        }),
        tone: "neutral",
      });
    }
  }

  // The travelling merchant: an optional gift for watching an ad. Same quiet
  // rules as a flash quest (nothing waiting on the player, tutorial over), and
  // a long breather between visits.
  let merchantOffer = state.merchantOffer ?? null;
  const merchantCooldownTick = state.merchantCooldownTick;
  if (
    !merchantOffer &&
    nothingWaiting &&
    merchantMayAppear({ ...state, merchantOffer, merchantCooldownTick }) &&
    Math.random() < MERCHANT_CHANCE
  ) {
    merchantOffer = makeMerchantOffer(state, nextId++);
  }

  // The demand cycle rolls over on its own fixed schedule (unlike the random
  // seasonal event below): when the current one ends the already-published
  // forecast takes over, and a fresh forecast is rolled for the cycle after
  // it. Rolling the forecast one cycle ahead is what lets the player stockpile
  // before a spike instead of only reacting once prices have already moved.
  let demandCycle = state.demandCycle;
  let nextDemandCycle = state.nextDemandCycle;
  if (demandCycle && nextDemandCycle && state.tick + 1 >= demandCycle.endTick) {
    demandCycle = nextDemandCycle;
    const eligible = GOODS.filter((g) => isGoodUnlocked(g, state)).map((g) => g.id);
    nextDemandCycle = rollDemandCycle(demandCycle.endTick, TICKS_PER_GAME_DAY, eligible);
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.demandCycleStarted", {
        hot: demandCycle.hotGoodIds.map((id) => GOODS_BY_ID[id].icon).join(" "),
        glut: GOODS_BY_ID[demandCycle.gluttedGoodId].icon,
      }),
      tone: "neutral",
    });
  }

  // Seasonal events run purely on ticks — no player action can complete or
  // interrupt one, so both the expiry check and the spawn roll live here
  // rather than in a reducer post-processing step (contrast with mini quests).
  let activeSeasonalEvent: EconomyState["activeSeasonalEvent"] = state.activeSeasonalEvent;
  if (activeSeasonalEvent && state.tick + 1 >= activeSeasonalEvent.expiresAtTick) {
    const endedTemplate = SEASONAL_EVENT_TEMPLATES_BY_ID[activeSeasonalEvent.templateId];
    if (endedTemplate) {
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, "msg.seasonalEventEnded", {
          icon: endedTemplate.icon,
          title: { key: endedTemplate.titleKey },
        }),
        tone: "neutral",
      });
    }
    activeSeasonalEvent = null;
  }
  if (!activeSeasonalEvent && Math.random() < SEASONAL_EVENT_CHANCE) {
    const template = SEASONAL_EVENT_TEMPLATES[Math.floor(Math.random() * SEASONAL_EVENT_TEMPLATES.length)];
    activeSeasonalEvent = {
      id: nextId,
      templateId: template.id,
      triggeredAtTick: state.tick + 1,
      expiresAtTick: state.tick + 1 + template.durationTicks,
    };
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.seasonalEventStarted", {
        icon: template.icon,
        title: { key: template.titleKey },
      }),
      tone: "good",
    });
  }

  // Flash deals run purely on ticks, same reasoning as seasonal events above
  // — no player action starts, extends, or interrupts one.
  let activeFlashDeal: EconomyState["activeFlashDeal"] = state.activeFlashDeal;
  if (activeFlashDeal && state.tick + 1 >= activeFlashDeal.expiresAtTick) {
    const endedGood = GOODS_BY_ID[activeFlashDeal.goodId];
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.flashDealEnded", {
        good: { key: endedGood.nameKey },
      }),
      tone: "neutral",
    });
    activeFlashDeal = null;
  }
  if (!activeFlashDeal && !settling && Math.random() < FLASH_DEAL_CHANCE) {
    const eligible = GOODS.filter((g) => isGoodUnlocked(g, state));
    if (eligible.length > 0) {
      const good = eligible[Math.floor(Math.random() * eligible.length)];
      const direction: FlashDealDirection = Math.random() < 0.5 ? "crash" : "spike";
      activeFlashDeal = {
        id: nextId,
        goodId: good.id,
        direction,
        triggeredAtTick: state.tick + 1,
        expiresAtTick: state.tick + 1 + FLASH_DEAL_DURATION_TICKS,
      };
      const pct = Math.round(Math.abs(1 - flashDealMultiplier(direction)) * 100);
      newEvents.push({
        id: nextId++,
        ...eventFields(
          state.language,
          direction === "crash" ? "msg.flashDealStartedCrash" : "msg.flashDealStartedSpike",
          { icon: good.icon, good: { key: good.nameKey }, pct }
        ),
        tone: "good",
      });
    }
  }

  let taxCashDelta = estimateTaxIncomePerTick({ ...state, happiness }) * doctrineMods.taxIncomeMult;
  if (happiness <= ANGRY_THRESHOLD && Math.random() < ANGRY_EVENT_CHANCE) {
    const penalty = Math.min(state.cash + taxCashDelta, ANGRY_CASH_PENALTY);
    taxCashDelta -= penalty;
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.angryUprising", {
        amount: formatNumberUtil(penalty, state.language),
      }),
      tone: "bad",
    });
  } else if (happiness >= CONTENT_THRESHOLD && Math.random() < CONTENT_EVENT_CHANCE) {
    taxCashDelta += CONTENT_CASH_BONUS;
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.contentDonation", { amount: CONTENT_CASH_BONUS }),
      tone: "good",
    });
  }

  // inflationRate is bounded and mean-reverting (see the comment where
  // inflationTarget is computed above), but the index is that rate's
  // running PRODUCT — a sustained-happy town sits at a negative target
  // indefinitely, and compounding even a mild, stable negative rate for
  // long enough decays the index toward zero with no way back, dragging
  // every good's price down through priceFromSupply's inflationIndex/100
  // term. See INFLATION_INDEX_FLOOR.
  const inflationIndex = Math.max(INFLATION_INDEX_FLOOR, state.inflationIndex * (1 + inflationRate));
  const inflationHistory = pushCapped(state.inflationHistory, inflationIndex, HISTORY_LEN);

  // Permanent, run-independent bonus from past prestiges (see PRESTIGE).
  const prestigeProductionMult =
    1 +
    state.prestigeLevel * PRESTIGE_PRODUCTION_BONUS_PER_LEVEL +
    perkProductionBonus(state.prestigePerks) +
    // Every town rank ever reached (see townRanks.ts) adds a small sliver
    // too — sticky like prestige, but earned within a single run instead
    // of requiring a reset, so there's always a next rank worth chasing.
    state.townRankIndex * TOWN_RANK_PRODUCTION_BONUS_PER_RANK +
    // A leveled guild adds a little more (see guildPerks.ts).
    guildProductionBonus(state.guildLevel) +
    hallOutputBonus(state.guildProjects);
  const seasonalTemplate = activeSeasonalEvent
    ? SEASONAL_EVENT_TEMPLATES_BY_ID[activeSeasonalEvent.templateId]
    : null;

  // Hired staff (see workers.ts) cost a wage every tick, capped at what the
  // treasury can actually afford this tick — a shortfall lays off just
  // enough workers (arbitrary but deterministic order) to cover the rest,
  // rather than letting cash go negative.
  let workers = state.workers;
  let totalWorkers = GOODS.reduce((sum, g) => sum + workers[g.id], 0);
  // wages follow the town price index, so a payroll costs the same share of the
  // economy at any price level
  const wagePerTick = workerWagePerTick(state.inflationIndex);
  let workerWageCost = totalWorkers * wagePerTick;
  const availableForWages = state.cash + taxCashDelta;
  let laidOff = 0;
  while (workerWageCost > availableForWages && totalWorkers > 0) {
    const g = GOODS.find((good) => workers[good.id] > 0);
    if (!g) break;
    workers = { ...workers, [g.id]: workers[g.id] - 1 };
    totalWorkers -= 1;
    workerWageCost = totalWorkers * wagePerTick;
    laidOff++;
  }
  if (laidOff > 0) {
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.workersLaidOff", { count: laidOff }),
      tone: "bad",
    });
  }

  const weeklyTheme = weeklyThemeForDate(todayKey());
  const goods = { ...state.goods };
  let productionToday = { ...state.productionToday };
  for (const good of GOODS) {
    const gs = goods[good.id];
    const { min: minSupply, max: maxSupply } = supplyBounds(good);
    const noise = 1 + (Math.random() - 0.5) * PRODUCTION_NOISE;
    const researchedProductionMult = researchMultiplier(state.researched, good.id, "production");
    const researchedValueMult = researchMultiplier(state.researched, good.id, "value");
    const seasonalMult =
      seasonalTemplate && seasonalTemplate.affectedGoods.includes(good.id)
        ? seasonalTemplate.priceMultiplier
        : 1;
    const themeMult = weeklyThemeMultiplier(weeklyTheme, good.id);
    const flashMult =
      activeFlashDeal && activeFlashDeal.goodId === good.id
        ? flashDealMultiplier(activeFlashDeal.direction)
        : 1;
    // A demand cycle bites twice: once directly on the price, and once through
    // supply below, which the scarcity curve then prices in again. Neither half
    // alone reads as a real shortage.
    const demandMult = demandPriceMultiplier(demandCycle, good.id);
    const workerProductionMult = 1 + workers[good.id] * WORKER_PRODUCTION_BONUS_PER_WORKER;
    const doctrineProductionMult = doctrineMods.productionMult;
    const propertyProductionMult = propertyProductionMultiplier(state.ownedProperties, good.id);
    const production =
      good.baseProduction *
      productionEfficiency *
      noise *
      researchedProductionMult *
      prestigeProductionMult *
      workerProductionMult *
      propertyProductionMult *
      doctrineProductionMult *
      seasonProductionMultiplier(season, good.id) *
      // What it is made from, if anything: a workshop short of its raw
      // material cannot make its quota however happy the town is. Read off
      // last tick's shelves, which is what gives the chain its lag — the
      // shortage upstream shows up downstream a day or two later, and that
      // gap is the whole trade.
      productionInputFactor(
        good,
        (id) => state.goods[id].supply,
        (id) => GOODS_BY_ID[id].baseSupply
      );
    productionToday[good.id] = (productionToday[good.id] ?? 0) + production;
    let supply =
      gs.supply +
      (production - good.baseProduction) +
      demandSupplyDelta(demandCycle, good) +
      rivalSupplyDelta(state.rivalActivities, good.id, good.baseProduction, RIVAL_TRADERS_BY_ID);
    const shockPct = supplyShocks[good.id];
    if (shockPct) supply *= 1 + shockPct;
    supply = clamp(supply, minSupply, maxSupply);
    const demandPressure = clamp(
      gs.demandPressure * DEMAND_PRESSURE_DECAY,
      -DEMAND_PRESSURE_MAX,
      DEMAND_PRESSURE_MAX
    );
    const priceJitter = 1 + (Math.random() - 0.5) * 2 * PRICE_JITTER_PCT;
    // What grain, wool, milk, wood, iron and sand cost feeds straight into
    // what's made from them — read off last tick's prices for the same
    // reason productionInputFactor reads off last tick's supply above: it's
    // the one order every good in the loop can agree on regardless of where
    // either one falls in GOODS.
    const costFactor = inputCostFactor(
      good,
      (id) => state.goods[id].price,
      (id) => GOODS_BY_ID[id].basePrice
    );
    const inputCostMult = 1 + INPUT_COST_PASS_THROUGH * (costFactor - 1);
    const rawPrice =
      priceFromSupply(
        good.basePrice *
          researchedValueMult *
          seasonalMult *
          themeMult *
          flashMult *
          demandMult *
          inputCostMult,
        good.baseSupply,
        good.elasticity,
        supply,
        inflationIndex
      ) *
      (1 + demandPressure) *
      priceJitter;
    // scarcityFactor is a power curve, so a noisy tick landing while supply
    // already sits far from baseSupply gets exponentiated into a jarring
    // one-tick jump. Stepping toward rawPrice instead of jumping to it keeps
    // the market constantly moving (the noise above still pushes every
    // tick) without any single tick reading as a spike or a bug.
    const price = clamp(rawPrice, gs.price * (1 - MAX_PRICE_STEP_PCT), gs.price * (1 + MAX_PRICE_STEP_PCT));

    goods[good.id] = {
      ...gs,
      // food keeps badly: a little of the stock spoils every tick
      holding: afterSpoilage(good.id, gs.holding, Math.random()),
      price,
      supply,
      demandPressure,
      history: pushCapped(gs.history, price, HISTORY_LEN),
    };
  }

  // Each house works one market for a couple of days, then moves on. Rolling
  // the next spell here (rather than on demand) keeps what they are doing
  // stable long enough for the player to send a caravan at it.
  const eligibleGoodIds = GOODS.filter((g) => isGoodUnlocked(g, state)).map((g) => g.id);
  const allTownIds = TOWNS.map((tn) => tn.id);
  const tradingHouses = state.tradingHouses.map((a) =>
    state.tick + 1 >= a.untilTick
      ? rollActivity(a.houseId, state.tick + 1, TICKS_PER_GAME_DAY, allTownIds, eligibleGoodIds)
      : a
  );

  // Rivals also work on rotating goods, but they're on your home market
  // instead of foreign markets. When they move on, roll new activities.
  const rivalActivities = state.rivalActivities.map((a) =>
    state.tick + 1 >= a.untilTick
      ? rollRivalActivity(a.rivalId, state.tick + 1, TICKS_PER_GAME_DAY, eligibleGoodIds)
      : a
  );

  const foreignTowns = { ...state.foreignTowns };
  for (const town of TOWNS) {
    const ts = foreignTowns[town.id];
    const prices = { ...ts.prices };
    const supply = { ...ts.supply };
    for (const good of GOODS) {
      const { min: minSupply, max: maxSupply } = supplyBounds(good);
      const s = supply[good.id];
      const reverted =
        s +
        (good.baseSupply - s) * FOREIGN_SUPPLY_REVERSION +
        (Math.random() - 0.5) * good.baseProduction * FOREIGN_NOISE +
        // A house cornering this market bends its price through the same
        // scarcity curve everything else uses, rather than by fiat.
        houseSupplyDelta(tradingHouses, town.id, good.id, good.baseProduction);
      const clamped = clamp(reverted, minSupply, maxSupply);
      supply[good.id] = clamped;
      const researchedValueMult = researchMultiplier(state.researched, good.id, "value");
      prices[good.id] = priceFromSupply(
        good.basePrice * town.specialty[good.id] * researchedValueMult,
        good.baseSupply,
        good.elasticity,
        clamped,
        inflationIndex
      );
    }
    foreignTowns[town.id] = { prices, supply };
  }

  const assets = { ...state.assets };
  for (const asset of ASSETS) {
    const as = assets[asset.id];
    let noise = (Math.random() - 0.5) * 2 * asset.volatility;
    if (Math.random() < ASSET_SPIKE_CHANCE) {
      noise += (Math.random() - 0.5) * 2 * asset.volatility * ASSET_SPIKE_MULT;
    }
    const price = clamp(
      as.price * (1 + asset.drift + noise),
      asset.basePrice * ASSET_MIN_FACTOR,
      asset.basePrice * ASSET_MAX_FACTOR
    );
    assets[asset.id] = { ...as, price, history: pushCapped(as.history, price, HISTORY_LEN) };
  }

  let loan = state.loan
    ? { ...state.loan, remainingBalance: state.loan.remainingBalance * (1 + state.loan.interestRatePerTick) }
    : null;

  const nextTick = state.tick + 1;
  const stillTraveling: Caravan[] = [];
  const propertyIncomePerTick =
    propertyPassiveIncomePerTick(state.ownedProperties) * doctrineMods.propertyIncomeMult;
  let cash = state.cash + taxCashDelta + propertyIncomePerTick - workerWageCost;
  if (loan) {
    // The loan has a term (see loanDue.ts): warnings as it falls due, then the bank
    // collects from the treasury if it stays unpaid.
    const due = applyLoanDue(loan, cash, state.tick);
    cash = due.cash;
    loan = due.loan;
    if (due.notice) {
      const key =
        due.notice === "dueSoon"
          ? "msg.loanDueSoon"
          : due.notice === "overdue"
            ? "msg.loanOverdue"
            : "msg.loanCollected";
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, key, { amount: formatNumberUtil(due.taken, state.language) }),
        tone: "bad",
      });
    }
    if (loan.remainingBalance <= 0.01) loan = null;
  }
  let dailyCashEarned = state.dailyProgress.cashEarned + Math.max(0, taxCashDelta) + propertyIncomePerTick;
  let totalCaravansCompleted = state.stats.totalCaravansCompleted;
  for (const caravan of state.caravans) {
    if (caravan.arrivesAtTick > nextTick) {
      stillTraveling.push(caravan);
      continue;
    }
    const town = TOWNS_BY_ID[caravan.townId];
    const good = GOODS_BY_ID[caravan.goodId];
    totalCaravansCompleted += 1;
    const effectiveRaidChance = Math.max(
      0,
      CARAVAN_RAID_CHANCE - state.upgrades.guardTower * UPGRADES_BY_ID.guardTower.effectPerLevel
    );
    const wasRaided = !caravan.insured && Math.random() < effectiveRaidChance;
    const deliveredAmount = wasRaided
      ? caravan.amount *
        (1 - (CARAVAN_RAID_LOSS_MIN + Math.random() * (CARAVAN_RAID_LOSS_MAX - CARAVAN_RAID_LOSS_MIN)))
      : caravan.amount;
    if (caravan.direction === "export") {
      cash += deliveredAmount;
      dailyCashEarned += deliveredAmount;
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, wasRaided ? "msg.caravanRaidedExport" : "msg.caravanReturnedExport", {
          town: { key: town.nameKey },
          amount: formatNumberUtil(deliveredAmount, state.language),
          qty: caravan.qty,
          good: { key: good.nameKey },
        }),
        tone: wasRaided ? "bad" : "good",
      });
    } else {
      const gs = goods[caravan.goodId];
      goods[caravan.goodId] = { ...gs, holding: gs.holding + deliveredAmount };
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, wasRaided ? "msg.caravanRaidedImport" : "msg.caravanReturnedImport", {
          town: { key: town.nameKey },
          qty: Math.round(deliveredAmount),
          good: { key: good.nameKey },
        }),
        tone: wasRaided ? "bad" : "good",
      });
    }
  }

  if (Math.random() < LOST_TREASURE_CHANCE) {
    const treasureAmount = Math.max(
      LOST_TREASURE_MIN_AMOUNT,
      Math.min(
        Math.round(cash * LOST_TREASURE_PCT_OF_CASH),
        LOST_TREASURE_MAX_PER_RANK * (state.townRankIndex + 1)
      )
    );
    cash += treasureAmount;
    dailyCashEarned += treasureAmount;
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.lostTreasureFound", {
        amount: formatNumberUtil(treasureAmount, state.language),
      }),
      tone: "good",
    });
  }

  const stillOpenContracts: ForwardContract[] = [];
  let contractsWon = state.stats.contractsWon;
  for (const contract of state.contracts) {
    if (contract.maturesAtTick > nextTick) {
      stillOpenContracts.push(contract);
      continue;
    }
    const settlePrice = goods[contract.goodId].price;
    const priceDelta =
      contract.direction === "long" ? settlePrice - contract.strikePrice : contract.strikePrice - settlePrice;
    // A loss can never exceed the margin put up at signing — no margin
    // calls, no negative cash, just a simple "worst case you lose your
    // deposit" retail-style contract.
    const payoff = Math.max(priceDelta * contract.qty, -contract.margin);
    cash += contract.margin + payoff;
    dailyCashEarned += Math.max(0, payoff);
    if (payoff >= 0) contractsWon += 1;
    const contractGood = GOODS_BY_ID[contract.goodId];
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, payoff >= 0 ? "msg.contractProfit" : "msg.contractLoss", {
        good: { key: contractGood.nameKey },
        amount: formatNumberUtil(Math.abs(payoff), state.language),
      }),
      tone: payoff >= 0 ? "good" : "bad",
    });
  }

  const stillOpenBulkContracts: BulkContract[] = [];
  for (const contract of state.bulkContracts) {
    if (contract.maturesAtTick > nextTick) {
      stillOpenBulkContracts.push(contract);
      continue;
    }
    const payout = contract.qty * contract.lockedPricePerUnit;
    cash += payout;
    dailyCashEarned += payout;
    const contractGood = GOODS_BY_ID[contract.goodId];
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.bulkContractDelivered", {
        qty: contract.qty,
        good: { key: contractGood.nameKey },
        amount: formatNumberUtil(payout, state.language),
      }),
      tone: "good",
    });
  }

  const gameOver = inflationIndex >= config.hyperinflationIndex;
  if (gameOver && !state.gameOver) {
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.hyperinflationGameOver"),
      tone: "bad",
    });
  }

  // A warning before the run can end: hyperinflation used to arrive with no
  // notice a new player could act on. One at 70% of the limit, a last one at 90%,
  // re-armed once the index has fallen well back.
  let inflationWarnLevel = state.inflationWarnLevel ?? 0;
  if (!gameOver) {
    const danger = inflationIndex / config.hyperinflationIndex;
    if (danger >= 0.9 && inflationWarnLevel < 2) {
      inflationWarnLevel = 2;
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, "msg.inflationDanger2", {
          index: Math.round(inflationIndex),
          limit: config.hyperinflationIndex,
        }),
        tone: "bad",
      });
    } else if (danger >= 0.7 && inflationWarnLevel < 1) {
      inflationWarnLevel = 1;
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, "msg.inflationDanger1", {
          index: Math.round(inflationIndex),
          limit: config.hyperinflationIndex,
        }),
        tone: "bad",
      });
    } else if (danger < 0.55) {
      inflationWarnLevel = 0;
    }
  }

  // A "new record" is only worth celebrating once per run: compare against
  // priorBestNetWorth (the bar set by previous runs, snapshotted at the last
  // prestige/reset) rather than the continuously-climbing bestNetWorthEver,
  // which would otherwise fire on almost every tick while simply playing.
  const netWorthNow = computeNetWorth({ ...state, cash, goods, assets, loan });
  const netWorthHistory = pushCapped(state.netWorthHistory, netWorthNow, HISTORY_LEN);
  const beatPersonalRecord =
    !state.recordBrokenThisRun && state.priorBestNetWorth > 0 && netWorthNow > state.priorBestNetWorth;
  if (beatPersonalRecord) {
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.newNetWorthRecord", {
        amount: formatNumberUtil(netWorthNow, state.language),
      }),
      tone: "good",
    });
  }

  const rivalNetWorth =
    state.rivalNetWorth * (1 + RIVAL_TOWN_GROWTH_RATE + (Math.random() - 0.5) * RIVAL_TOWN_GROWTH_JITTER);
  const rivalCurrentlyAhead = rivalNetWorth > netWorthNow;
  // The flag tracks the truth either way — only the announcement waits, so
  // a player past the grace period is not told about a lead change that
  // happened while they were still finding the buy button.
  const announceRival = !rivalCurrentlyAhead || gameDayFromTick(state.tick) > RIVAL_TOWN_GRACE_DAYS;
  if (rivalCurrentlyAhead !== state.rivalCurrentlyAhead && announceRival) {
    newEvents.push({
      id: nextId++,
      ...eventFields(
        state.language,
        rivalCurrentlyAhead ? "msg.rivalTownOvertookYou" : "msg.rivalTownOvertaken",
        {
          amount: formatNumberUtil(rivalCurrentlyAhead ? rivalNetWorth : netWorthNow, state.language),
        }
      ),
      tone: rivalCurrentlyAhead ? "bad" : "good",
    });
  }

  // Bounty system: filter expired, spawn new ones
  const activeBounties = state.activeBounties.filter((b) => b.expiresAt > nextTick);
  if (activeBounties.length < BOUNTY_MAX_ACTIVE && Math.random() < BOUNTY_SPAWN_CHANCE) {
    const rivalId =
      Object.keys(RIVAL_TRADERS_BY_ID)[Math.floor(Math.random() * Object.keys(RIVAL_TRADERS_BY_ID).length)];
    const goodId = GOODS.filter((g) => isGoodUnlocked(g, state)).map((g) => g.id)[
      Math.floor(Math.random() * GOODS.filter((g) => isGoodUnlocked(g, state)).map((g) => g.id).length)
    ];
    const good = GOODS_BY_ID[goodId];
    const side = Math.random() < 0.5 ? "buying" : "selling";
    const quantity = Math.round(good.baseProduction * (2 + Math.random() * 2));
    const priceMultiplier = 1 + (side === "buying" ? -0.2 : 0.2);
    const reward = scaledGoalReward(
      Math.round(quantity * good.basePrice * priceMultiplier * BOUNTY_REWARD_BONUS),
      state.townRankIndex
    );
    activeBounties.push({
      id: generateBountyId(),
      rivalId,
      goodId,
      side,
      quantity,
      priceMultiplier,
      reward,
      expiresAt: nextTick + BOUNTY_DURATION_TICKS,
      fulfilled: 0,
    });
    newEvents.push({
      id: nextId++,
      ...eventFields(state.language, "msg.bountyAppeared", {
        rivalName: { key: RIVAL_TRADERS_BY_ID[rivalId]?.nameKey || "rival.unknown" },
        good: { key: good.nameKey },
        side: { key: side === "buying" ? "bounty.buying" : "bounty.selling" },
        qty: quantity,
        reward: formatNumberUtil(reward, state.language),
      }),
      tone: "good",
    });
  }

  // Production quota system: check if day just changed
  const currentDay = gameDayFromTick(nextTick);
  const previousDay = gameDayFromTick(state.tick);
  let productionQuotas = state.productionQuotas;
  if (currentDay > previousDay) {
    productionQuotas = generateDailyQuotas();
    productionToday = Object.fromEntries(GOODS.map((g) => [g.id, 0])) as Record<GoodId, number>;
  }

  // Award bonuses for completed quotas
  let quotaBonusCash = 0;
  const quietEventIds = new Set<number>();
  for (const quota of state.productionQuotas) {
    // Only for goods the town can actually trade: a "Paper target reached" bonus
    // on day one, for a good that is still behind a locked door, means nothing
    // to the player and reads as a mistake.
    if (!isGoodUnlocked(GOODS_BY_ID[quota.goodId], state)) continue;
    const produced = productionToday[quota.goodId] ?? 0;
    if (produced >= quota.target && state.productionToday[quota.goodId] < quota.target) {
      quotaBonusCash += quota.bonus;
      // A few coins for one good is bookkeeping, not news: it goes in the
      // event log but does not pop a banner over the screen (fourteen goods
      // used to mean fourteen banners a day).
      if (quota.bonus < QUOTA_BANNER_MIN_BONUS) quietEventIds.add(nextId);
      newEvents.push({
        id: nextId++,
        ...eventFields(state.language, "msg.quotaMet", {
          good: { key: GOODS_BY_ID[quota.goodId].nameKey },
          bonus: formatNumberUtil(quota.bonus, state.language),
        }),
        tone: "good",
      });
    }
  }

  const loud = newEvents.filter((e) => !quietEventIds.has(e.id));
  const lastEvent = loud.length > 0 ? loud[loud.length - 1] : state.lastEvent;
  const eventLog =
    newEvents.length > 0
      ? [...newEvents].reverse().concat(state.eventLog).slice(0, EVENT_LOG_CAP)
      : state.eventLog;

  return {
    ...state,
    tick: nextTick,
    inflationRate,
    inflationIndex,
    inflationHistory,
    goods,
    foreignTowns,
    assets,
    caravans: stillTraveling,
    contracts: stillOpenContracts,
    bulkContracts: stillOpenBulkContracts,
    cash: cash + quotaBonusCash,
    activeBounties,
    productionQuotas,
    productionToday,
    // A crisis knocks the villagers' mood down on the tick it lands, on top
    // of the supply damage; it eases back up from there at the usual rate.
    happiness: clamp(happiness - crisisHappinessLoss, 0, 100),
    nextId,
    lastEvent,
    eventLog,
    gameOver,
    inflationWarnLevel,
    paused: gameOver ? true : state.paused,
    stats: { ...state.stats, totalCaravansCompleted, contractsWon },
    lastSavedAt: Date.now(),
    pendingDecision,
    pendingRequest,
    pendingRivalOffer,
    lastInterruptionTick,
    activeMiniQuest,
    merchantOffer,
    merchantCooldownTick,
    activeSeasonalEvent,
    activeFlashDeal,
    demandCycle,
    nextDemandCycle,
    pendingCrisis,
    doctrine: state.doctrine,
    tradingHouses,
    rivalActivities,
    loan,
    workers,
    bestNetWorthEver: Math.max(state.bestNetWorthEver, netWorthNow),
    recordBrokenThisRun: state.recordBrokenThisRun || beatPersonalRecord,
    netWorthHistory,
    rivalNetWorth,
    rivalCurrentlyAhead,
    dailyProgress: { ...state.dailyProgress, cashEarned: dailyCashEarned },
  };
}
