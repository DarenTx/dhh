import {
  deriveExpenseTitle,
  expenseTitle,
  friendlyDate,
  groupByMonth,
  money,
  moneyWhole,
  monthLabel,
  monthRange,
  todayIso,
} from './format';

describe('format', () => {
  it('formats money with separators and two decimals', () => {
    expect(money(1234.5)).toBe('$1,234.50');
    expect(money('99')).toBe('$99.00');
    expect(money(null)).toBe('$0.00');
    expect(moneyWhole(1234.56)).toBe('$1,235');
  });

  it('todayIso uses local date', () => {
    expect(todayIso(new Date(2026, 11, 20, 23, 30))).toBe('2026-12-20');
  });

  it('monthRange handles February', () => {
    expect(monthRange(2026, 2)).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(monthRange(2026, 12)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
  });

  it('monthLabel and friendlyDate', () => {
    expect(monthLabel('2026-12')).toBe('December 2026');
    expect(friendlyDate('2026-12-20')).toBe('Dec 20, 2026');
  });

  it('groupByMonth sorts newest first', () => {
    const groups = groupByMonth(
      [{ d: '2026-11-02' }, { d: '2026-12-01' }, { d: '2026-11-20' }],
      (x) => x.d,
    );
    expect(groups.map((g) => g.key)).toEqual(['2026-12', '2026-11']);
    expect(groups[1].items).toHaveLength(2);
    expect(groups[0].label).toBe('December 2026');
  });

  it('expenseTitle prefers the title, falls back to a description clause', () => {
    expect(expenseTitle({ title: 'OGE electric — 1818 Ronald', description: 'long audit…' })).toBe(
      'OGE electric — 1818 Ronald',
    );
    expect(
      expenseTitle({
        title: null,
        description:
          'Momentum — OGE electric service at 1818 Ronald St for 2026-09-24 to 2026-10-23, $67.72. Settled off-statement in the November withholding.',
      }),
    ).toBe('Momentum — OGE electric service at 1818 Ronald St for 2026-09-24 to 2026-10-23,…');
    expect(expenseTitle({ title: '  ', description: '' })).toBe('Expense');
  });

  it('deriveExpenseTitle caps long single-clause descriptions', () => {
    const long =
      'Goldenwarm 10 Pack 3 inch Brushed Nickel Cabinet Pulls Cabinet Handles | Stainless Steel Drawer Pulls Silver Cabinet Handles for Kitchen';
    const derived = deriveExpenseTitle(long);
    expect(derived.length).toBeLessThanOrEqual(81);
    expect(derived.endsWith('…')).toBe(true);
  });
});
