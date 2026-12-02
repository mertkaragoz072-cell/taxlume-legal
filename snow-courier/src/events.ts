/**
 * Seasonal events: a window of the calendar year with a countdown, a bonus on gold and limited outfits.
 * Dates are local month/day pairs, so the same event comes back every year; a window may wrap past New Year.
 */
export type EventId = 'christmas' | 'newyear';

export interface SeasonEvent {
  id: EventId;
  from: readonly [month: number, day: number];
  to: readonly [month: number, day: number];
  /** The day the countdown counts down to. */
  target: readonly [month: number, day: number];
  /** Extra gold on every run while it is on (a fraction: 0.15 = +15%). */
  goldBonus: number;
}

export const EVENTS: readonly SeasonEvent[] = [
  { id: 'christmas', from: [12, 1], to: [12, 25], target: [12, 25], goldBonus: 0.15 },
  { id: 'newyear', from: [12, 26], to: [1, 6], target: [1, 1], goldBonus: 0.15 },
];

const ord = (m: number, d: number): number => m * 100 + d;

function inWindow(e: SeasonEvent, date: Date): boolean {
  const now = ord(date.getMonth() + 1, date.getDate());
  const a = ord(...e.from);
  const b = ord(...e.to);
  return a <= b ? now >= a && now <= b : now >= a || now <= b;
}

export function activeEvent(date: Date = new Date()): SeasonEvent | null {
  return EVENTS.find((e) => inWindow(e, date)) ?? null;
}

const startOfDay = (d: Date): number => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

/** Whole days from `date` until the event's target day: 0 on the day itself, negative after it. */
export function daysToTarget(e: SeasonEvent, date: Date = new Date()): number {
  let year = date.getFullYear();
  // A New Year countdown that is read in January refers to this January, not the next one.
  if (e.target[0] === 1 && date.getMonth() === 11) year += 1;
  const target = Date.UTC(year, e.target[0] - 1, e.target[1]);
  return Math.round((target - startOfDay(date)) / 86_400_000);
}

/** Days left in the whole window (the day itself counts as 1). */
export function daysLeft(e: SeasonEvent, date: Date = new Date()): number {
  let year = date.getFullYear();
  const endsNextYear = ord(...e.from) > ord(...e.to) && date.getMonth() === 11;
  if (endsNextYear) year += 1;
  const end = Date.UTC(year, e.to[0] - 1, e.to[1]);
  return Math.max(1, Math.round((end - startOfDay(date)) / 86_400_000) + 1);
}

export const eventGoldBonus = (date: Date = new Date()): number => activeEvent(date)?.goldBonus ?? 0;
