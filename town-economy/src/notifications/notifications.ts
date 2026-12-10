import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { improvementNameKey, pendingList } from "../economy/construction";
import { GOODS_BY_ID } from "../economy/goods";
import { computeNetWorth, PRESTIGE_UNLOCK_NET_WORTH, TICK_MS } from "../economy/useEconomy";
import { EconomyState } from "../economy/types";
import { TOWNS_BY_ID } from "../economy/towns";
import { t } from "../i18n/t";
import { upcomingEventReminders } from "./eventReminders";

const CHANNEL_ID = "town-economy-default";
const UNHAPPY_HAPPINESS_THRESHOLD = 30;
const UNHAPPY_WARNING_DELAY_SEC = 2 * 60 * 60; // 2 hours
const LOAN_REMINDER_DELAY_SEC = 3 * 60 * 60; // 3 hours
const PRESTIGE_READY_DELAY_SEC = 60 * 60; // 1 hour
const DAILY_REMINDER_HOUR = 20;
const MIN_SCHEDULE_SECONDS = 5;

// Wrapped because this runs at import time, and an import that throws takes
// the whole app with it: the JS bundle never finishes evaluating, App never
// renders, and the splash screen — which is only hidden once the app is
// ready — stays up forever with nothing on it to say what happened.
// Notifications are a nicety here; the game must open without them.
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
} catch {
  /* notifications simply will not be handled in the foreground */
}

export async function ensureNotificationChannel(language: EconomyState["language"]): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: t(language, "notif.channelName"),
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  } catch {
    // no-op: channels aren't available everywhere (e.g. web preview)
  }
}

async function requestPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const result = await Notifications.requestPermissionsAsync();
    return result.granted;
  } catch {
    return false;
  }
}

async function scheduleSafely(input: Notifications.NotificationRequestInput): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync(input);
  } catch {
    // scheduling isn't available everywhere (e.g. web preview); ignore
  }
}

/**
 * Called when the app goes to the background: schedules local
 * notifications for whatever the player would otherwise miss — caravans
 * arriving, villagers about to revolt, and a reminder to come back for
 * the daily bonus. Cancels anything previously scheduled first so
 * re-backgrounding doesn't stack duplicates.
 */
export async function scheduleBackgroundNotifications(state: EconomyState): Promise<void> {
  const granted = await requestPermission();
  if (!granted) return;

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // ignore
  }

  for (const caravan of state.caravans) {
    const remainingTicks = caravan.arrivesAtTick - state.tick;
    if (remainingTicks <= 0) continue;
    const seconds = Math.max(MIN_SCHEDULE_SECONDS, Math.round((remainingTicks * TICK_MS) / 1000));
    const town = TOWNS_BY_ID[caravan.townId];
    const good = GOODS_BY_ID[caravan.goodId];
    const townName = t(state.language, town.nameKey);
    const goodName = t(state.language, good.nameKey);
    await scheduleSafely({
      content: {
        title: t(state.language, "notif.caravanTitle"),
        body:
          caravan.direction === "export"
            ? t(state.language, "notif.caravanExportBody", {
                town: townName,
                qty: caravan.qty,
                good: goodName,
              })
            : t(state.language, "notif.caravanImportBody", {
                town: townName,
                qty: caravan.qty,
                good: goodName,
              }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
        repeats: false,
      },
    });
  }

  // Something under construction finishes while the player is away.
  for (const item of pendingList(state)) {
    const seconds = Math.max(MIN_SCHEDULE_SECONDS, Math.round((item.readyAt - Date.now()) / 1000));
    if (item.readyAt <= Date.now()) continue;
    await scheduleSafely({
      content: {
        title: t(state.language, "notif.buildTitle"),
        body: t(state.language, "notif.buildBody", { name: t(state.language, improvementNameKey(item)) }),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, repeats: false },
    });
  }

  if (state.happiness < UNHAPPY_HAPPINESS_THRESHOLD && state.taxRate > 0 && !state.gameOver) {
    await scheduleSafely({
      content: {
        title: t(state.language, "notif.unhappyTitle"),
        body: t(state.language, "notif.unhappyBody", { happiness: Math.round(state.happiness) }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: UNHAPPY_WARNING_DELAY_SEC,
        repeats: false,
      },
    });
  }

  // A loan just sits there accruing interest while the app is closed — worth
  // a nudge distinct from the general daily reminder.
  if (state.loan && !state.gameOver) {
    await scheduleSafely({
      content: {
        title: t(state.language, "notif.loanTitle"),
        body: t(state.language, "notif.loanBody", {
          amount: Math.round(state.loan.remainingBalance),
        }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: LOAN_REMINDER_DELAY_SEC,
        repeats: false,
      },
    });
  }

  // Prestiging is a deliberate action, not something that happens on its
  // own — unlike the trade/metropol unlocks, a player who hits the net
  // worth bar and then closes the app would otherwise never be told.
  if (!state.gameOver && computeNetWorth(state) >= PRESTIGE_UNLOCK_NET_WORTH) {
    await scheduleSafely({
      content: {
        title: t(state.language, "notif.prestigeReadyTitle"),
        body: t(state.language, "notif.prestigeReadyBody"),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: PRESTIGE_READY_DELAY_SEC,
        repeats: false,
      },
    });
  }

  if (!state.gameOver) {
    // Rotates through whichever context is most relevant right now instead
    // of always showing the same generic line — a streak in progress is
    // the strongest hook, then unfinished daily quests, then a fallback.
    const incompleteDailyQuests = state.dailyQuests.filter((q) => !q.completed).length;
    const dailyReminderBody =
      state.streak.count > 0
        ? t(state.language, "notif.dailyReminderBodyStreak", { count: state.streak.count })
        : incompleteDailyQuests > 0
          ? t(state.language, "notif.dailyReminderBodyQuests", { count: incompleteDailyQuests })
          : t(state.language, "notif.dailyReminderBodyDefault");
    await scheduleSafely({
      content: {
        title: t(state.language, "notif.dailyReminderTitle"),
        body: dailyReminderBody,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: DAILY_REMINDER_HOUR,
        minute: 0,
      },
    });
    await scheduleWinBack(state);
    await scheduleEventReminders(state);
  }
}

/** The monthly festival and the weekly goal: a message on the morning each one
 * opens, and one on the last evening if the goal is still unfinished. */
async function scheduleEventReminders(state: EconomyState): Promise<void> {
  for (const r of upcomingEventReminders(state, new Date())) {
    await scheduleSafely({
      content: { title: t(state.language, r.titleKey), body: t(state.language, r.bodyKey) },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at },
    });
  }
}

/** Win-back: a player who has not opened the game for 3 and for 7 days gets one
 * message each, about what is waiting rather than a generic "come back". */
async function scheduleWinBack(state: EconomyState): Promise<void> {
  const day = 24 * 60 * 60;
  const lines: { seconds: number; title: string; body: string }[] = [
    {
      seconds: 3 * day,
      title: t(state.language, "notif.comeBack3Title"),
      body: t(state.language, "notif.comeBack3Body"),
    },
    {
      seconds: 7 * day,
      title: t(state.language, "notif.comeBack7Title"),
      body: t(state.language, "notif.comeBack7Body"),
    },
  ];
  for (const l of lines) {
    await scheduleSafely({
      content: { title: l.title, body: l.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: l.seconds,
        repeats: false,
      },
    });
  }
}

/** Called when the app comes back to the foreground: pending local
 * notifications are no longer needed since the player is here now. */
export async function cancelBackgroundNotifications(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // ignore
  }
}
