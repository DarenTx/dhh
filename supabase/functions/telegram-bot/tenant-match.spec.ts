import { matchTenant, TenantRosterEntry } from './tenant-match';

const roster: TenantRosterEntry[] = [
  { tenantId: 't1', firstName: 'Nathan', lastName: 'Kirk', propertyId: 'p1', leaseId: 'l1' },
  { tenantId: 't2', firstName: 'Ashley', lastName: 'Prewitt', propertyId: 'p1', leaseId: 'l1' },
  { tenantId: 't3', firstName: 'Nathan', lastName: 'Smith', propertyId: 'p2', leaseId: 'l2' },
  { tenantId: 't4', firstName: 'Maria', lastName: 'Garcia', propertyId: 'p3', leaseId: 'l3' },
];

describe('matchTenant', () => {
  it('matches an exact full name', () => {
    expect(matchTenant('Nathan Kirk', roster)?.tenantId).toBe('t1');
    expect(matchTenant('nathan smith', roster)?.tenantId).toBe('t3');
  });

  it('matches a unique first name', () => {
    expect(matchTenant('Ashley', roster)?.tenantId).toBe('t2');
    expect(matchTenant('Maria', roster)?.tenantId).toBe('t4');
  });

  it('returns null for an ambiguous first name', () => {
    expect(matchTenant('Nathan', roster)).toBeNull();
  });

  it('disambiguates a shared first name by property', () => {
    expect(matchTenant('Nathan', roster, 'p2')?.tenantId).toBe('t3');
    expect(matchTenant('Nathan', roster, 'p1')?.tenantId).toBe('t1');
    expect(matchTenant('Nathan', roster, 'p3')).toBeNull();
  });

  it('returns null for unknown or partial names', () => {
    expect(matchTenant('Bob', roster)).toBeNull();
    expect(matchTenant('Nathan Jones', roster)).toBeNull();
    expect(matchTenant('Kirk', roster)).toBeNull();
    expect(matchTenant('', roster)).toBeNull();
    expect(matchTenant(null, roster)).toBeNull();
    expect(matchTenant(undefined, roster)).toBeNull();
  });

  it('tolerates punctuation and extra whitespace', () => {
    expect(matchTenant('  Ashley   Prewitt ', roster)?.tenantId).toBe('t2');
  });
});

import { resolveTenantNoteTarget } from './tenant-match';

describe('resolveTenantNoteTarget', () => {
  it('resolves an occupant reference by house to the sole tenant', () => {
    // e.g. "the lady in <Maria's house> had a death in the family"
    expect(resolveTenantNoteTarget(null, roster, 'p3')).toEqual({
      kind: 'tenant',
      entry: roster[3],
    });
  });

  it('prefers an identified tenant over house-level resolution', () => {
    expect(resolveTenantNoteTarget('Ashley', roster, 'p1')).toEqual({
      kind: 'tenant',
      entry: roster[1],
    });
  });

  it('files at lease level when the house has several tenants and none is identified', () => {
    expect(resolveTenantNoteTarget(null, roster, 'p1')).toEqual({
      kind: 'lease',
      propertyId: 'p1',
      leaseId: 'l1',
    });
  });

  it('falls back to a house note when the house is vacant', () => {
    expect(resolveTenantNoteTarget(null, roster, 'p-vacant')).toEqual({
      kind: 'house',
      propertyId: 'p-vacant',
    });
  });

  it('returns null with neither a name match nor a house', () => {
    expect(resolveTenantNoteTarget(null, roster, null)).toBeNull();
    expect(resolveTenantNoteTarget('Bob', roster, null)).toBeNull();
  });
});
