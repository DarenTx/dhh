import { describe, expect, it } from 'vitest';
import { computeVacancy, leaseCoversDate, VacancyLease } from './vacancy';

const TODAY = '2026-12-21';

function lease(partial: Partial<VacancyLease>): VacancyLease {
  return {
    property_id: 'p1',
    start_date: '2025-12-01',
    end_date: '2026-11-18',
    monthly_rent: 1150,
    status: 'inactive',
    is_active: false,
    ...partial,
  };
}

describe('leaseCoversDate', () => {
  it('covers inside the lease term, including open-ended leases', () => {
    expect(leaseCoversDate(lease({ status: 'active', is_active: true }), '2026-06-01')).toBe(true);
    expect(
      leaseCoversDate(lease({ status: 'active', is_active: true, end_date: null }), TODAY),
    ).toBe(true);
  });

  it('does not cover before start, after end, or when inactive/deactivated', () => {
    expect(leaseCoversDate(lease({ status: 'active', is_active: true }), '2025-11-30')).toBe(false);
    expect(leaseCoversDate(lease({ status: 'active', is_active: true }), TODAY)).toBe(false);
    expect(leaseCoversDate(lease({ status: 'inactive', is_active: true }), '2026-06-01')).toBe(
      false,
    );
    expect(leaseCoversDate(lease({ status: 'active', is_active: false }), '2026-06-01')).toBe(
      false,
    );
  });
});

describe('computeVacancy', () => {
  it('returns null when a lease covers today', () => {
    const leases = [lease({ status: 'active', is_active: true, end_date: '2027-03-01' })];
    expect(computeVacancy('p1', leases, [], [], TODAY)).toBeNull();
  });

  it('dates the vacancy from a soft-deleted eviction lease (512 S 3rd shape)', () => {
    const info = computeVacancy('p1', [lease({})], [], [], TODAY);
    expect(info?.start).toBe('2026-11-19');
    expect(info?.days).toBe(33);
    expect(info?.basisRent).toBe(1150);
    // 1150 × 12 / 365 × 33 days
    expect(info?.lostRent).toBeCloseTo(1247.67, 2);
    expect(info?.total).toBeCloseTo(1247.67, 2);
  });

  it('counts a lease that ended yesterday as one day vacant', () => {
    const info = computeVacancy('p1', [lease({ end_date: '2026-12-20' })], [], [], TODAY);
    expect(info?.start).toBe(TODAY);
    expect(info?.days).toBe(1);
  });

  it('uses the most recent prior lease for start and rent basis', () => {
    const leases = [
      lease({ start_date: '2024-01-01', end_date: '2025-01-01', monthly_rent: 900 }),
      lease({}),
    ];
    const info = computeVacancy('p1', leases, [], [], TODAY);
    expect(info?.start).toBe('2026-11-19');
    expect(info?.basisRent).toBe(1150);
  });

  it('reports unknown start with no cost math when there is no prior lease', () => {
    const info = computeVacancy('p1', [], [], [], TODAY);
    expect(info?.start).toBeNull();
    expect(info?.days).toBeNull();
    expect(info?.lostRent).toBeNull();
    expect(info?.total).toBeNull();
  });

  it('still reports a future lease when the start is unknown', () => {
    const leases = [
      lease({ status: 'active', is_active: true, start_date: '2027-01-15', end_date: null }),
    ];
    const info = computeVacancy('p1', leases, [], [], TODAY);
    expect(info?.start).toBeNull();
    expect(info?.nextLeaseStart).toBe('2027-01-15');
  });

  it('splits owner expenses into turn vs other, inside the window only', () => {
    const expenses = [
      {
        property_id: 'p1',
        date: '2026-12-01',
        amount: 300,
        status: 'approved',
        categoryName: 'Repairs',
      },
      {
        property_id: 'p1',
        date: '2026-12-02',
        amount: 100,
        status: 'approved',
        categoryName: 'Cleaning and maintenance',
      },
      {
        property_id: 'p1',
        date: '2026-12-18',
        amount: 45,
        status: 'approved',
        categoryName: 'Auto and travel',
      },
      // Before the vacancy, rejected, and another house: all excluded.
      {
        property_id: 'p1',
        date: '2026-11-01',
        amount: 999,
        status: 'approved',
        categoryName: 'Repairs',
      },
      {
        property_id: 'p1',
        date: '2026-12-03',
        amount: 999,
        status: 'rejected',
        categoryName: 'Repairs',
      },
      {
        property_id: 'p2',
        date: '2026-12-03',
        amount: 999,
        status: 'approved',
        categoryName: 'Repairs',
      },
    ];
    const info = computeVacancy('p1', [lease({})], expenses, [], TODAY);
    expect(info?.turnCosts).toBe(400);
    expect(info?.otherOwnerCosts).toBe(45);
    expect(info?.ownerExpenseCount).toBe(3);
    expect(info?.total).toBeCloseTo(1247.67 + 445, 2);
  });

  it('counts statement charges for full vacant months only', () => {
    const statements = [
      // Partial first month (vacancy starts Nov 19): excluded.
      { property_id: 'p1', period_start: '2026-11-01', management_fee: 50, other_expenses: 200 },
      // Full vacant month: included, fee + other expenses.
      { property_id: 'p1', period_start: '2026-12-01', management_fee: 0, other_expenses: 176.89 },
      // Future month: excluded.
      { property_id: 'p1', period_start: '2027-01-01', management_fee: 0, other_expenses: 500 },
    ];
    const info = computeVacancy('p1', [lease({})], [], statements, TODAY);
    expect(info?.statementMonths).toBe(1);
    expect(info?.statementCosts).toBeCloseTo(176.89, 2);
  });

  it('totals costs alone when the prior rent is missing', () => {
    const expenses = [
      {
        property_id: 'p1',
        date: '2026-12-01',
        amount: 300,
        status: 'approved',
        categoryName: 'Repairs',
      },
    ];
    const info = computeVacancy('p1', [lease({ monthly_rent: 0 })], expenses, [], TODAY);
    expect(info?.basisRent).toBeNull();
    expect(info?.lostRent).toBeNull();
    expect(info?.total).toBe(300);
  });
});
