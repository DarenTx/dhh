import { describe, expect, it } from 'vitest';
import {
  buildStatementAnnouncement,
  statementIntentRows,
  statementMonth,
  STATEMENT_INTENT_TTL_MS,
} from './statement-announcement';

const rows = [
  {
    property_address: '512 S 3rd St',
    total_income: 0,
    total_expenses: 177,
    disbursement: -177,
  },
  {
    property_address: '503 S 3rd St',
    total_income: 1200,
    total_expenses: 72,
    disbursement: 1128,
  },
  {
    property_address: '1818 Ronald St',
    total_income: 1600,
    total_expenses: 924.5,
    disbursement: 675.5,
  },
];

describe('buildStatementAnnouncement', () => {
  it('keeps the announcement text and highlights', () => {
    const a = buildStatementAnnouncement(rows, '2026-12-01');
    expect(a.text).toContain('📊 December 2026 statement from Momentum is in and filed.');
    expect(a.text).toContain(
      'Revenue $2,800.00 · Expenses $1,173.50 · Disbursement $1,626.50 across 3 houses.',
    );
    expect(a.text).toContain('No income: 512 S 3rd St.');
    expect(a.text).toContain('Negative disbursement: 512 S 3rd St ($-177.00).');
    expect(a.text).toContain('Larger expenses: 1818 Ronald St ($924.50 expenses).');
    expect(a.text).toContain('Ask me anything about it with /ask.');
  });

  it('adds a See the numbers button deep-linking to Money at the statement month', () => {
    const a = buildStatementAnnouncement(rows, '2026-12-01');
    expect(a.month).toBe('2026-12');
    expect(a.replyMarkup).toEqual({
      inline_keyboard: [
        [
          {
            text: '📊 See the numbers',
            url: 'https://t.me/Dahl_Heritage_Homes_Bot/app?startapp=money-2026-12',
          },
        ],
      ],
    });
  });

  it('omits the button when the period is unparseable', () => {
    const a = buildStatementAnnouncement(rows, 'not-a-date');
    expect(a.month).toBeNull();
    expect(a.replyMarkup).toBeNull();
    expect(a.text).toContain('statement from Momentum is in and filed.');
  });
});

describe('statementMonth', () => {
  it('extracts YYYY-MM and rejects junk', () => {
    expect(statementMonth('2027-01-01')).toBe('2027-01');
    expect(statementMonth('2027-13-01')).toBeNull();
    expect(statementMonth('')).toBeNull();
    expect(statementMonth(null)).toBeNull();
    expect(statementMonth(undefined)).toBeNull();
  });
});

describe('statementIntentRows', () => {
  it('seeds one money intent per owner, deduped, expiring after the TTL', () => {
    const now = new Date('2027-01-15T12:00:00Z');
    const intents = statementIntentRows([111, 222, 111, null, undefined], '2026-12-01', now);
    expect(intents).toEqual([
      {
        telegram_user_id: 111,
        target: 'money-2026-12',
        expires_at: new Date(now.getTime() + STATEMENT_INTENT_TTL_MS).toISOString(),
      },
      {
        telegram_user_id: 222,
        target: 'money-2026-12',
        expires_at: new Date(now.getTime() + STATEMENT_INTENT_TTL_MS).toISOString(),
      },
    ]);
  });

  it('seeds nothing for an unparseable period', () => {
    expect(statementIntentRows([111], 'junk')).toEqual([]);
  });
});
