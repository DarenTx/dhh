// Pure builder for the monthly statement Telegram announcement.
//
// When a Momentum statement parses and passes its math checks,
// inbound-email posts this to the siblings group. The message carries
// a "See the numbers" inline button deep-linking into the Mini App's
// Money tab at the statement month
// (https://t.me/Dahl_Heritage_Homes_Bot/app?startapp=money-2026-12).
//
// Telegram's client dropped the startapp parameter on the inline-
// button path in the 2026-12-24 live test, so the announcement also
// seeds a short-lived per-owner server-side intent
// (telegram_mini_app_intents, target 'money-YYYY-MM'): telegram-auth
// routes that owner's first production open inside the window to
// Money at the statement month even if the parameter never arrives,
// then consumes the intent. See telegram-auth/intent.ts.

export interface StatementAnnouncementRow {
  property_address: string;
  total_income: number;
  total_expenses: number;
  disbursement: number;
}

/** How long a statement announcement routes first opens to Money.
 *  Long enough for a sister to tap days later, short enough that an
 *  unrelated open weeks on is never hijacked. Consumed per owner on
 *  first production open either way. */
export const STATEMENT_INTENT_TTL_MS = 72 * 60 * 60_000;

/** '2026-12' from a period_start like '2026-12-01', else null. */
export function statementMonth(periodStart: string | null | undefined): string | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}/.exec(String(periodStart ?? ''));
  return m ? `${m[1]}-${m[2]}` : null;
}

export interface StatementAnnouncement {
  text: string;
  /** Telegram reply_markup, or null when the month is unparseable
   *  (announcement still posts, just without the button). */
  replyMarkup: { inline_keyboard: { text: string; url: string }[][] } | null;
  month: string | null;
}

export function buildStatementAnnouncement(
  rows: StatementAnnouncementRow[],
  periodStart: string,
): StatementAnnouncement {
  const total = (k: 'total_income' | 'total_expenses' | 'disbursement') =>
    rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  const money = (n: number) =>
    `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const monthName = new Date(periodStart + 'T12:00:00').toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const zeroIncome = rows
    .filter((r) => Number(r.total_income) === 0)
    .map((r) => r.property_address);
  const negative = rows
    .filter((r) => Number(r.disbursement) < 0)
    .map((r) => `${r.property_address} (${money(Number(r.disbursement))})`);
  const bigExpenses = rows
    .filter((r) => Number(r.total_expenses) > 500)
    .map((r) => `${r.property_address} (${money(Number(r.total_expenses))} expenses)`);
  const lines = [
    `📊 ${monthName} statement from Momentum is in and filed.`,
    `Revenue ${money(total('total_income'))} · Expenses ${money(total('total_expenses'))} · Disbursement ${money(total('disbursement'))} across ${rows.length} houses.`,
  ];
  if (zeroIncome.length) lines.push(`No income: ${zeroIncome.join(', ')}.`);
  if (negative.length) lines.push(`Negative disbursement: ${negative.join(', ')}.`);
  if (bigExpenses.length) lines.push(`Larger expenses: ${bigExpenses.join(', ')}.`);
  lines.push('Ask me anything about it with /ask.');

  const month = statementMonth(periodStart);
  return {
    text: lines.join('\n'),
    month,
    replyMarkup: month
      ? {
          inline_keyboard: [
            [
              {
                text: '📊 See the numbers',
                url: `https://t.me/Dahl_Heritage_Homes_Bot/app?startapp=money-${month}`,
              },
            ],
          ],
        }
      : null,
  };
}

/** Per-owner intent rows seeded when the announcement is sent, so a
 *  dropped startapp parameter still lands each owner on Money at the
 *  statement month on their first production open in the window. */
export function statementIntentRows(
  telegramUserIds: (number | null | undefined)[],
  periodStart: string,
  now: Date = new Date(),
): { telegram_user_id: number; target: string; expires_at: string }[] {
  const month = statementMonth(periodStart);
  if (!month) return [];
  const expires = new Date(now.getTime() + STATEMENT_INTENT_TTL_MS).toISOString();
  return [...new Set(telegramUserIds.filter((id): id is number => Boolean(id)))].map((id) => ({
    telegram_user_id: id,
    target: `money-${month}`,
    expires_at: expires,
  }));
}
