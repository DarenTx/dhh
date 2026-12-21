import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { unwrap, unwrapList, unwrapVoid } from './unwrap';

export interface Lease {
  id: string;
  property_id: string;
  start_date: string;
  end_date: string | null;
  monthly_rent: number;
  security_deposit: number;
  /** Storage path in the lease-documents bucket (or legacy full URL), not always a URL. */
  document_url: string | null;
  status: 'active' | 'inactive';
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeaseWithProperty extends Lease {
  property: { id: string; address_line1: string } | null;
}

export type CreateLeaseData = Pick<
  Lease,
  'property_id' | 'start_date' | 'end_date' | 'monthly_rent' | 'security_deposit' | 'status'
> & { document_url?: string | null };

export type UpdateLeaseData = Partial<
  Pick<
    Lease,
    'start_date' | 'end_date' | 'monthly_rent' | 'security_deposit' | 'document_url' | 'status'
  >
>;

@Injectable({ providedIn: 'root' })
export class LeaseService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  /**
   * Every lease on file, including soft-deleted rows. Vacancy math needs
   * the history: an eviction deactivates the lease, and that row's end
   * date is what dates the vacancy.
   */
  getAllLeases(): Observable<Lease[]> {
    return from(
      this.supabase
        .from('leases')
        .select('*')
        .order('start_date', { ascending: false })
        .then((result) => unwrapList<Lease>(result)),
    );
  }

  /** Lease history for one house, including soft-deleted rows. */
  getLeaseHistoryForProperty(propertyId: string): Observable<Lease[]> {
    return from(
      this.supabase
        .from('leases')
        .select('*')
        .eq('property_id', propertyId)
        .order('start_date', { ascending: false })
        .then((result) => unwrapList<Lease>(result)),
    );
  }

  getLeasesForProperty(propertyId: string): Observable<Lease[]> {
    return from(
      this.supabase
        .from('leases')
        .select('*')
        .eq('property_id', propertyId)
        .eq('is_active', true)
        .order('start_date', { ascending: false })
        .then((result) => unwrapList<Lease>(result)),
    );
  }

  createLease(data: CreateLeaseData): Observable<Lease> {
    return from(
      this.supabase
        .from('leases')
        .insert(data)
        .select()
        .single()
        .then((result) => unwrap<Lease>(result)),
    );
  }

  updateLease(id: string, data: UpdateLeaseData): Observable<Lease> {
    return from(
      this.supabase
        .from('leases')
        .update(data)
        .eq('id', id)
        .select()
        .single()
        .then((result) => unwrap<Lease>(result)),
    );
  }

  deactivateLease(id: string): Observable<void> {
    return from(
      this.supabase
        .from('leases')
        .update({ is_active: false, status: 'inactive' })
        .eq('id', id)
        .then(unwrapVoid),
    );
  }

  getLeasesForTenant(tenantId: string): Observable<LeaseWithProperty[]> {
    return from(
      this.supabase
        .from('lease_tenants')
        .select('lease:lease_id(*, property:properties(id, address_line1))')
        .eq('tenant_id', tenantId)
        .then((result) =>
          unwrapList(result)
            .map((row) => (row as unknown as { lease: LeaseWithProperty | null }).lease)
            .filter((lease): lease is LeaseWithProperty => lease !== null)
            .sort((a, b) => b.start_date.localeCompare(a.start_date)),
        ),
    );
  }
}
