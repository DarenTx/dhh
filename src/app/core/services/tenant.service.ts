import { inject, Injectable } from '@angular/core';
import { filter, firstValueFrom, from, Observable, take } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { unwrap, unwrapList, unwrapVoid } from './unwrap';
import { AuthenticationService } from '../auth/authentication.service';
import { roleFromSession } from '../role/user-role';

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
  private readonly auth = inject(AuthenticationService);

  /**
   * Full tenant rows include email/phone and are RLS-restricted to
   * admin/manager. View-only reads the contact-free tenants_public view.
   * Wait for the session so the role is known before choosing.
   */
  private async tenantTable(): Promise<'tenants' | 'tenants_public'> {
    const session = await firstValueFrom(
      this.auth.getSession().pipe(
        filter((value) => value !== null),
        take(1),
      ),
    );
    const role = roleFromSession(session);
    return role === 'admin' || role === 'manager' ? 'tenants' : 'tenants_public';
  }

  getTenants(): Observable<Tenant[]> {
    return from(
      this.tenantTable().then((table) =>
        table === 'tenants'
          ? this.supabase
              .from('tenants')
              .select('*')
              .eq('is_active', true)
              .order('last_name')
              .order('first_name')
              .then((result) => unwrapList<Tenant>(result))
          : this.supabase
              .from('tenants_public')
              .select('*')
              .eq('is_active', true)
              .order('last_name')
              .order('first_name')
              .then((result) => unwrapList<Tenant>(result)),
      ),
    );
  }

  getTenant(id: string): Observable<Tenant> {
    return from(
      this.tenantTable().then((table) =>
        table === 'tenants'
          ? this.supabase
              .from('tenants')
              .select('*')
              .eq('id', id)
              .single()
              .then((result) => unwrap<Tenant>(result))
          : this.supabase
              .from('tenants_public')
              .select('*')
              .eq('id', id)
              .single()
              .then((result) => unwrap<Tenant>(result)),
      ),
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
        .select('tenant_id')
        .eq('lease_id', leaseId)
        .then(async (result) => {
          const ids = unwrapList<{ tenant_id: string }>(result).map((row) => row.tenant_id);
          return this.getTenantsByIds(ids);
        }),
    );
  }

  /** One query for many leases (was one query per lease in property-detail). */
  getTenantsForLeases(leaseIds: string[]): Observable<Record<string, Tenant[]>> {
    if (leaseIds.length === 0) return from(Promise.resolve({}));
    return from(
      this.supabase
        .from('lease_tenants')
        .select('lease_id, tenant_id')
        .in('lease_id', leaseIds)
        .then(async (result) => {
          const links = unwrapList<{ lease_id: string; tenant_id: string }>(result);
          const tenants = await this.getTenantsByIds([...new Set(links.map((l) => l.tenant_id))]);
          const byId = new Map(tenants.map((tenant) => [tenant.id, tenant]));
          const byLease: Record<string, Tenant[]> = {};
          for (const id of leaseIds) byLease[id] = [];
          for (const link of links) {
            const tenant = byId.get(link.tenant_id);
            if (tenant) byLease[link.lease_id].push(tenant);
          }
          return byLease;
        }),
    );
  }

  private async getTenantsByIds(ids: string[]): Promise<Tenant[]> {
    if (ids.length === 0) return [];
    const table = await this.tenantTable();
    const result =
      table === 'tenants'
        ? await this.supabase.from('tenants').select('*').in('id', ids)
        : await this.supabase.from('tenants_public').select('*').in('id', ids);
    return unwrapList<Tenant>(result);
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
