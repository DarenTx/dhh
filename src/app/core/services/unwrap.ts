/**
 * Unwrap a Supabase/PostgREST result: throw on error, return data.
 * Replaces the `if (error) throw error; return data ?? []` envelope that
 * was copy-pasted through every service (~111 sites).
 *
 * The typed client (database.types.ts) checks table/column/filter names
 * at compile time; the generic here is the single boundary where a row
 * shape is asserted as the domain type (status unions, join shapes).
 */
export interface SupabaseResult<T> {
  data: T | null;
  error: unknown;
}

export function unwrap<T>(result: SupabaseResult<unknown>): T {
  if (result.error) throw result.error;
  return result.data as T;
}

/** Like unwrap, but null data becomes an empty list. */
export function unwrapList<T>(result: SupabaseResult<unknown>): T[] {
  if (result.error) throw result.error;
  return (result.data ?? []) as T[];
}

/** Throw on error, return nothing (writes with no returning row). */
export function unwrapVoid(result: { error: unknown }): void {
  if (result.error) throw result.error;
}
