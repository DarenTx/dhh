// Tenant-name matching for silent Telegram note filing.
//
// Pure logic, no Deno/Supabase imports, so it can be unit-tested with
// Vitest. The bot only files a tenant note when the name the classifier
// extracted matches exactly one current tenant — ambiguous or unknown
// names file nothing rather than guessing at a person's record.

export interface TenantRosterEntry {
  tenantId: string;
  firstName: string;
  lastName: string;
  propertyId: string;
  leaseId: string;
}

function normalize(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Match a classifier-extracted tenant name against the current roster.
 *
 * Rules, in order:
 *  1. Exact full name ("Nathan Kirk") — unique match required.
 *  2. Single token matching a unique first name ("Nathan").
 *  3. If several tenants share the name, a known propertyId (the house
 *     the message was about) can disambiguate to exactly one.
 *
 * Returns null for no match or unresolved ambiguity.
 */
export function matchTenant(
  tenantName: string | null | undefined,
  roster: TenantRosterEntry[],
  propertyId?: string | null,
): TenantRosterEntry | null {
  const wanted = normalize(String(tenantName ?? ''));
  if (!wanted) return null;

  const fullNameMatches = roster.filter(
    (t) => normalize(`${t.firstName} ${t.lastName}`) === wanted,
  );
  const candidates =
    fullNameMatches.length > 0
      ? fullNameMatches
      : wanted.includes(' ')
        ? []
        : roster.filter((t) => normalize(t.firstName) === wanted);

  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1 && propertyId) {
    const atProperty = candidates.filter((t) => t.propertyId === propertyId);
    if (atProperty.length === 1) return atProperty[0];
  }
  return null;
}

export type TenantNoteTarget =
  | { kind: 'tenant'; entry: TenantRosterEntry }
  | { kind: 'lease'; propertyId: string; leaseId: string }
  | { kind: 'house'; propertyId: string };

/**
 * Decide where an occupant fact ("the lady in 512 S 3rd had a death in
 * the family") should be filed. Siblings usually reference the tenant by
 * house, not by name, so resolution is:
 *  1. A name/description that matches exactly one tenant -> that tenant.
 *  2. No identified tenant, but the house has exactly one current
 *     tenant -> that tenant.
 *  3. House has several tenants and the message doesn't say which ->
 *     property + lease, tenant_id null. Attaching to a guessed person
 *     (or duplicating the note onto everyone) would put a possibly
 *     sensitive fact on the wrong record; lease-level keeps it findable
 *     via the house without misattributing it.
 *  4. House is vacant (no current tenant) -> plain house note; there is
 *     nobody to attach it to.
 *  5. No name match and no house -> null, file nothing.
 */
export function resolveTenantNoteTarget(
  tenantName: string | null | undefined,
  roster: TenantRosterEntry[],
  propertyId?: string | null,
): TenantNoteTarget | null {
  const named = matchTenant(tenantName, roster, propertyId);
  if (named) return { kind: 'tenant', entry: named };
  if (!propertyId) return null;

  const atHouse = roster.filter((t) => t.propertyId === propertyId);
  if (atHouse.length === 1) return { kind: 'tenant', entry: atHouse[0] };
  if (atHouse.length > 1) {
    return { kind: 'lease', propertyId, leaseId: atHouse[0].leaseId };
  }
  return { kind: 'house', propertyId };
}
