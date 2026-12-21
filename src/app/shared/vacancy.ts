/**
 * Vacancy-cost derivation, shared by Home, the houses list, and house detail.
 *
 * A house is vacant when no active lease covers today. The vacancy window
 * starts the day after the most recent lease ended (lease history includes
 * soft-deleted rows — an eviction deactivates the lease, and that row is
 * exactly the one that dates the vacancy). Without a prior lease end the
 * start is unknown and no cost math is shown.
 *
 * Lost rent is an estimate: last lease rent prorated daily (rent × 12 / 365).
 * Costs are actuals from two distinct sources, labelled separately so they
 * are never silently double-counted:
 *  - Momentum statement charges for full vacant months (the partial first
 *    month is excluded — its expenses may predate the vacancy).
 *  - Owner-paid expenses dated inside the window, split into turn/re-lease
 *    categories vs everything else (utilities, travel, …).
 */

export interface VacancyLease {
  property_id: string;
  start_date: string;
  end_date: string | null;
  monthly_rent: number | string;
  status: string;
  is_active: boolean;
}

export interface VacancyExpense {
  property_id: string | null;
  date: string;
  amount: number | string;
  status: string;
  /** IRS category name, when the caller loaded it. */
  categoryName?: string | null;
}

export interface VacancyStatement {
  property_id: string;
  period_start: string;
  management_fee: number | string;
  other_expenses: number | string;
}

export interface VacancyInfo {
  /** First vacant day (YYYY-MM-DD), or null when no prior lease dates it. */
  start: string | null;
  /** Inclusive days vacant through today, or null when start is unknown. */
  days: number | null;
  /** Last lease rent used for the lost-rent estimate. */
  basisRent: number | null;
  lostRent: number | null;
  /** Momentum statement charges for full vacant months. */
  statementCosts: number;
  statementMonths: number;
  /** Owner-paid turn/re-lease costs inside the window. */
  turnCosts: number;
  /** Other owner-paid costs inside the window (utilities, travel, …). */
  otherOwnerCosts: number;
  ownerExpenseCount: number;
  /** lostRent (when known) + all costs. Null when the start is unknown. */
  total: number | null;
  /** Start of a future lease already on file, when there is one. */
  nextLeaseStart: string | null;
}

const TURN_CATEGORIES = new Set([
  'Repairs',
  'Cleaning and maintenance',
  'Legal and other professional fees',
  'Advertising',
  'Commissions',
]);

const DAY_MS = 24 * 60 * 60 * 1000;

function dayMs(iso: string): number {
  return new Date(`${iso.slice(0, 10)}T12:00:00`).getTime();
}

function isoOf(ms: number): string {
  const d = new Date(ms);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** True when an active lease covers `today` (YYYY-MM-DD). */
export function leaseCoversDate(lease: VacancyLease, today: string): boolean {
  return (
    lease.status === 'active' &&
    lease.is_active &&
    lease.start_date <= today &&
    (lease.end_date === null || lease.end_date >= today)
  );
}

/**
 * Vacancy info for one house, or null when a lease covers today.
 * `expenses`/`statements` may be empty (e.g. view-only role cannot read
 * them); costs then read as zero and the caller labels the total as
 * lost-rent-only.
 */
export function computeVacancy(
  propertyId: string,
  leases: VacancyLease[],
  expenses: VacancyExpense[],
  statements: VacancyStatement[],
  today: string,
): VacancyInfo | null {
  const mine = leases.filter((l) => l.property_id === propertyId);
  if (mine.some((l) => leaseCoversDate(l, today))) return null;

  const nextLeaseStart =
    mine
      .filter((l) => l.status === 'active' && l.is_active && l.start_date > today)
      .map((l) => l.start_date)
      .sort()[0] ?? null;

  const prior = mine
    .filter((l) => l.end_date !== null && l.end_date < today)
    .sort(
      (a, b) => b.end_date!.localeCompare(a.end_date!) || b.start_date.localeCompare(a.start_date),
    )[0];

  if (!prior) {
    return {
      start: null,
      days: null,
      basisRent: null,
      lostRent: null,
      statementCosts: 0,
      statementMonths: 0,
      turnCosts: 0,
      otherOwnerCosts: 0,
      ownerExpenseCount: 0,
      total: null,
      nextLeaseStart,
    };
  }

  const start = isoOf(dayMs(prior.end_date!) + DAY_MS);
  const days = Math.round((dayMs(today) - dayMs(start)) / DAY_MS) + 1;

  const basisRent = Number(prior.monthly_rent) > 0 ? Number(prior.monthly_rent) : null;
  const lostRent = basisRent === null ? null : (basisRent * 12 * days) / 365;

  let turnCosts = 0;
  let otherOwnerCosts = 0;
  let ownerExpenseCount = 0;
  for (const exp of expenses) {
    if (exp.property_id !== propertyId) continue;
    if (exp.status === 'rejected') continue;
    if (exp.date < start || exp.date > today) continue;
    ownerExpenseCount++;
    if (exp.categoryName && TURN_CATEGORIES.has(exp.categoryName)) {
      turnCosts += Number(exp.amount);
    } else {
      otherOwnerCosts += Number(exp.amount);
    }
  }

  // Full vacant months only: the statement month must start inside the
  // window, so a partial first month never bills pre-vacancy expenses.
  let statementCosts = 0;
  let statementMonths = 0;
  for (const st of statements) {
    if (st.property_id !== propertyId) continue;
    if (st.period_start < start || st.period_start > today) continue;
    statementMonths++;
    statementCosts += Number(st.management_fee) + Number(st.other_expenses);
  }

  const total = (lostRent ?? 0) + statementCosts + turnCosts + otherOwnerCosts;

  return {
    start,
    days,
    basisRent,
    lostRent,
    statementCosts,
    statementMonths,
    turnCosts,
    otherOwnerCosts,
    ownerExpenseCount,
    total,
    nextLeaseStart,
  };
}
