// /catchup window parsing, kept separate from index.ts so it is unit-testable.
//
//   /catchup        -> last 7 days
//   /catchup 24h    -> last 24 hours
//   /catchup 3d     -> last 3 days
//   /catchup 2w     -> last 2 weeks
//   /catchup 5      -> last 5 days (plain number = days)
// Windows are clamped to [1 hour, 30 days]. Anything unparseable falls
// back to the 7-day default rather than erroring in the group chat.

export interface CatchupWindow {
  /** Window length in milliseconds. */
  ms: number;
  /** Human label for the summary prompt, e.g. "the last 3 days". */
  label: string;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MIN_MS = HOUR_MS;
const MAX_MS = 30 * DAY_MS;
export const DEFAULT_CATCHUP_MS = 7 * DAY_MS;
/** Newest messages kept in a catchup summary; older ones are truncated. */
export const CATCHUP_MESSAGE_CAP = 300;

const UNIT_MS: Record<string, number> = {
  h: HOUR_MS,
  hr: HOUR_MS,
  hrs: HOUR_MS,
  hour: HOUR_MS,
  hours: HOUR_MS,
  d: DAY_MS,
  day: DAY_MS,
  days: DAY_MS,
  w: 7 * DAY_MS,
  wk: 7 * DAY_MS,
  wks: 7 * DAY_MS,
  week: 7 * DAY_MS,
  weeks: 7 * DAY_MS,
};

function labelFor(ms: number): string {
  if (ms % (7 * DAY_MS) === 0) {
    const weeks = ms / (7 * DAY_MS);
    return weeks === 1 ? 'the last week' : `the last ${weeks} weeks`;
  }
  if (ms % DAY_MS === 0) {
    const days = ms / DAY_MS;
    return days === 1 ? 'the last day' : `the last ${days} days`;
  }
  const hours = Math.round(ms / HOUR_MS);
  return hours === 1 ? 'the last hour' : `the last ${hours} hours`;
}

/**
 * Parse the argument after /catchup or /summary (the full message text is
 * accepted; the command itself, with optional @botname, is stripped).
 */
export function parseCatchupWindow(text: string): CatchupWindow {
  const arg = text
    .trim()
    .replace(/^\/(?:catchup|summary)(?:@\w+)?\b/i, '')
    .trim()
    .toLowerCase();
  const match = arg.match(/^(\d+(?:\.\d+)?)\s*([a-z]*)$/);
  if (!match) return { ms: DEFAULT_CATCHUP_MS, label: labelFor(DEFAULT_CATCHUP_MS) };
  const amount = Number(match[1]);
  const unit = match[2] === '' ? DAY_MS : UNIT_MS[match[2]];
  if (!Number.isFinite(amount) || amount <= 0 || unit === undefined) {
    return { ms: DEFAULT_CATCHUP_MS, label: labelFor(DEFAULT_CATCHUP_MS) };
  }
  const ms = Math.min(MAX_MS, Math.max(MIN_MS, Math.round(amount * unit)));
  return { ms, label: labelFor(ms) };
}
