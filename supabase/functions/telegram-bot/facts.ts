// Parsing helpers for the silent-filing classifier output.
//
// The classifier returns a facts array (one fact per house/topic) so a
// multi-house message files a note to each house instead of only the
// first. These helpers tolerate the old single-fact shape and strip the
// "(past house, sold/inactive)" label the prompt puts on sold houses.

export interface ClassifiedFact {
  kind?: string;
  property_address?: string | null;
  tenant_name?: string | null;
  amount?: number;
  miles?: number;
  one_way?: boolean;
  trip_date?: string | null;
  confidence?: number;
  title?: string;
  irs_category?: string;
  note?: string;
}

export const MAX_FACTS_PER_MESSAGE = 6;

export function parseClassifiedFacts(classified: unknown): ClassifiedFact[] {
  if (!classified || typeof classified !== 'object') return [];
  const c = classified as { facts?: unknown; kind?: unknown };
  if (Array.isArray(c.facts)) {
    return c.facts
      .filter((f): f is ClassifiedFact => Boolean(f) && typeof f === 'object')
      .slice(0, MAX_FACTS_PER_MESSAGE);
  }
  return typeof c.kind === 'string' ? [classified as ClassifiedFact] : [];
}

/** "1002 Elm (past house, sold/inactive)" -> "1002 Elm" for exact matching. */
export function stripPastHouseLabel(address: string): string {
  return address.replace(/\s*\(past house.*\)\s*$/i, '').trim();
}
