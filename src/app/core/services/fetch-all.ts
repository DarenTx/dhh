/**
 * Fetch every row of a PostgREST query, paging with explicit ranges.
 *
 * PostgREST silently caps unbounded selects at ~1,000 rows, which would
 * quietly corrupt client-side money totals. Any query whose full result
 * feeds a total must go through this helper instead of a bare select.
 *
 * The factory receives an inclusive [from, to] range and must return a
 * fresh query (Supabase query builders are single-use) resolving to the
 * usual `{ data, error }` shape.
 */
export const FETCH_ALL_PAGE_SIZE = 500;

export async function fetchAllRows<T>(
  queryPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize: number = FETCH_ALL_PAGE_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await queryPage(from, from + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
