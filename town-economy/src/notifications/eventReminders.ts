import { WEEKLY_CHALLENGE_TEMPLATES_BY_ID, isoWeekKey } from "../economy/weeklyChallenges";
import { FESTIVAL_WINDOW_DAYS, festivalMetric } from "../economy/townFestival";
import { EconomyState } from "../economy/types";

/** A dated reminder about something with a deadline: the monthly festival and
 * the weekly goal. These are the reasons to come back on a particular day
 * rather than "some time", so each says what is open and when it ends.
 *
 * Pure (no notification API here) so it can be tested with a fixed clock; the
 * scheduler in notifications.ts turns each entry into a one-off notification. */
export interface EventReminder {
  id: "festivalOpens" | "festivalLastDay" | "weeklyNew" | "weeklyLastDay";
  at: Date;
  titleKey: string;
  bodyKey: string;
}

const MORNING_HOUR = 10;
const EVENING_HOUR = 18;
/** Longer than this and the phone's own limits on scheduled notifications start to matter. */
const HORIZON_DAYS = 35;

function at(day: Date, hour: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 0, 0, 0);
}

/** "YYYY-MM-DD" in local time, the same shape the game's own date strings use. */
export function localDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function upcomingEventReminders(state: EconomyState, now: Date): EventReminder[] {
  if (state.gameOver) return [];
  const out: EventReminder[] = [];
  const horizon = new Date(now.getTime() + HORIZON_DAYS * 24 * 60 * 60 * 1000);
  const push = (r: EventReminder) => {
    if (r.at.getTime() > now.getTime() && r.at.getTime() <= horizon.getTime()) out.push(r);
  };

  // The festival opens on the 1st of every month.
  const firstOfNext = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const firstOfThis = new Date(now.getFullYear(), now.getMonth(), 1);
  push({
    id: "festivalOpens",
    at: at(firstOfThis, MORNING_HOUR),
    titleKey: "notif.festivalOpenTitle",
    bodyKey: "notif.festivalOpenBody",
  });
  push({
    id: "festivalOpens",
    at: at(firstOfNext, MORNING_HOUR),
    titleKey: "notif.festivalOpenTitle",
    bodyKey: "notif.festivalOpenBody",
  });

  // Its last evening, only if this month's goal is still open.
  const festival = state.festivalProgress;
  if (festival && !festival.claimed && festival.monthKey === localDateKey(now).slice(0, 7)) {
    const progress = festivalMetric(state.stats) - festival.startValue;
    if (progress < festival.target) {
      const lastDay = new Date(now.getFullYear(), now.getMonth(), FESTIVAL_WINDOW_DAYS);
      push({
        id: "festivalLastDay",
        at: at(lastDay, EVENING_HOUR),
        titleKey: "notif.festivalLastTitle",
        bodyKey: "notif.festivalLastBody",
      });
    }
  }

  // A new weekly goal on Monday morning.
  for (let i = 0; i < 8; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (day.getDay() === 1 && at(day, MORNING_HOUR).getTime() > now.getTime()) {
      push({
        id: "weeklyNew",
        at: at(day, MORNING_HOUR),
        titleKey: "notif.weeklyNewTitle",
        bodyKey: "notif.weeklyNewBody",
      });
      break;
    }
  }

  // The goal's last evening (Sunday), only if this week's goal is unfinished.
  const weekly = state.weeklyChallenge;
  const template = weekly ? WEEKLY_CHALLENGE_TEMPLATES_BY_ID[weekly.templateId] : undefined;
  if (weekly && template && !weekly.claimed) {
    const progress = template.metric(state.stats) - weekly.startValue;
    if (progress < weekly.target) {
      for (let i = 0; i < 8; i++) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        if (day.getDay() !== 0) continue;
        // Skip a Sunday that belongs to a later ISO week than the goal in hand.
        if (isoWeekKey(localDateKey(day)) === weekly.weekKey) {
          push({
            id: "weeklyLastDay",
            at: at(day, EVENING_HOUR),
            titleKey: "notif.weeklyLastTitle",
            bodyKey: "notif.weeklyLastBody",
          });
        }
        break;
      }
    }
  }

  return out;
}
