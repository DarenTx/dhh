import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { unwrap, unwrapList, unwrapVoid } from './unwrap';

export interface Tenant {
  id: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type CreateTenantData = Pick<Tenant, 'first_name' | 'last_name' | 'phone' | 'email'>;

export type UpdateTenantData = Partial<CreateTenantData>;

@Injectable({ providedIn: 'root' })
export class TenantService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  getTenants(): Observable<Tenant[]> {
    return from(
      this.supabase
        .from('tenants')
        .select('*')
        .eq('is_active', true)
        .order('last_name')
        .order('first_name')
        .then((result) => unwrapList<Tenant>(result)),
    );
  }

  getTenant(id: string): Observable<Tenant> {
    return from(
      this.supabase
        .from('tenants')
        .select('*')
        .eq('id', id)
        .single()
        .then((result) => unwrap<Tenant>(result)),
    );
  }

  createTenant(data: CreateTenantData): Observable<Tenant> {
    return from(
      this.supabase
        .from('tenants')
        .insert(data)
        .select()
        .single()
        .then((result) => unwrap<Tenant>(result)),
    );
  }

  updateTenant(id: string, data: UpdateTenantData): Observable<Tenant> {
    return from(
      this.supabase
        .from('tenants')
        .update(data)
        .eq('id', id)
        .select()
        .single()
        .then((result) => unwrap<Tenant>(result)),
    );
  }

  deactivateTenant(id: string): Observable<void> {
    return from(
      this.supabase.from('tenants').update({ is_active: false }).eq('id', id).then(unwrapVoid),
    );
  }

  getTenantsForLease(leaseId: string): Observable<Tenant[]> {
    return from(
      this.supabase
        .from('lease_tenants')
        .select('tenant:tenant_id(*)')
        .eq('lease_id', leaseId)
        .then((result) =>
          unwrapList(result).map((row) => (row as unknown as { tenant: Tenant }).tenant),
        ),
    );
  }

  /** One query for many leases (was one query per lease in property-detail). */
  getTenantsForLeases(leaseIds: string[]): Observable<Record<string, Tenant[]>> {
    if (leaseIds.length === 0) return from(Promise.resolve({}));
    return from(
      this.supabase
        .from('lease_tenants')
        .select('lease_id, tenant:tenant_id(*)')
        .in('lease_id', leaseIds)
        .then((result) => {
          const byLease: Record<string, Tenant[]> = {};
          for (const id of leaseIds) byLease[id] = [];
          for (const row of unwrapList<{ lease_id: string; tenant: Tenant }>(result)) {
            (byLease[row.lease_id] ??= []).push(row.tenant);
          }
          return byLease;
        }),
    );
  }

  linkTenantToLease(leaseId: string, tenantId: string): Observable<void> {
    return from(
      this.supabase
        .from('lease_tenants')
        .insert({ lease_id: leaseId, tenant_id: tenantId })
        .then(unwrapVoid),
    );
  }

  unlinkTenantFromLease(leaseId: string, tenantId: string): Observable<void> {
    return from(
      this.supabase
        .from('lease_tenants')
        .delete()
        .eq('lease_id', leaseId)
        .eq('tenant_id', tenantId)
        .then(unwrapVoid),
    );
  }
}
