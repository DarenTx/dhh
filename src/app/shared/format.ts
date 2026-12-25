/**
 * Single home for money/date formatting (was four currency styles and
 * several hand-rolled date helpers scattered across pages).
 */

/** "$1,234.56" — always two decimals, thousands separators. */
export function money(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "$1,235" — whole dollars, for headline figures. */
export function moneyWhole(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/** Local today as YYYY-MM-DD (not UTC — evening entries shouldn't stamp tomorrow). */
export function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** First/last day of a month as YYYY-MM-DD strings (month is 1-12). */
export function monthRange(year: number, month: number): { start: string; end: string } {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const last = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
  return { start, end };
}

/** "December 2026" from a YYYY-MM key or a Date. */
export function monthLabel(keyOrDate: string | Date): string {
  const d =
    typeof keyOrDate === 'string'
      ? new Date(Number(keyOrDate.slice(0, 4)), Number(keyOrDate.slice(5, 7)) - 1, 1)
      : keyOrDate;
  return d.toLocaleString('default', { month: 'long', year: 'numeric' });
}

/** "Dec 20, 2026, 5:42 PM" from an ISO datetime. */
export function dateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** Parse a YYYY-MM-DD date at local noon so timezones never shift the day. */
export function parseDateOnly(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T12:00:00`);
}

/** "Dec 20, 2026" from an ISO date/datetime string. */
export function friendlyDate(iso: string): string {
  return parseDateOnly(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface MonthGroup<T> {
  key: string;
  label: string;
  items: T[];
}

/** Group dated items by month, newest month first, preserving item order. */
export function groupByMonth<T>(items: T[], dateOf: (item: T) => string): MonthGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = dateOf(item).slice(0, 7);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, groupItems]) => ({ key, label: monthLabel(key), items: groupItems }));
}

/**
 * Short label for an expense in lists and feeds. `title` is the label;
 * `description` is the audit trail behind a tap. Rows written before
 * the title split (or by older clients) may have no title — fall back
 * to the first clause of the description so lists stay one line.
 */
export function expenseTitle(expense: {
  title?: string | null;
  description?: string | null;
}): string {
  const title = (expense.title ?? '').trim();
  if (title) return title;
  return deriveExpenseTitle(expense.description ?? '') || 'Expense';
}

/** First clause of a description, capped at list length. */
export function deriveExpenseTitle(description: string, maxLength = 80): string {
  const clean = description.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const clause = clean.split(/(?<=[.!?])\s|;\s/)[0].trim();
  const base = clause.length >= 12 ? clause : clean;
  if (base.length <= maxLength) return base;
  const cut = base.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}
