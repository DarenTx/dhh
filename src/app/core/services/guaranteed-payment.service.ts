import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { fetchAllRows } from './fetch-all';
import { unwrap, unwrapList, unwrapVoid } from './unwrap';
import { monthRange } from '../../shared/format';
import { HOURLY_RATE_USD } from '../config';

export interface GuaranteedPayment {
  id: string;
  work_date: string;
  hours_billed: number;
  /** Rate snapshotted when the entry was logged (USD/hour). */
  hourly_rate: number;
  /** Generated in DB: round(hours_billed * hourly_rate, 2). */
  amount: number;
  work_description: string;
  status: 'pending' | 'approved' | 'rejected';
  is_active: boolean;
  created_by: string | null;
  reimbursed_at: string | null;
  reimbursed_via: string | null;
  bank_transaction_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateGuaranteedPaymentPayload {
  work_date: string;
  hours_billed: number;
  work_description: string;
}

export interface UpdateGuaranteedPaymentPayload {
  work_date?: string;
  hours_billed?: number;
  work_description?: string;
}

@Injectable({ providedIn: 'root' })
export class GuaranteedPaymentService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  getPayment(id: string): Observable<GuaranteedPayment> {
    return from(
      this.supabase
        .from('guaranteed_payments')
        .select('*')
        .eq('id', id)
        .single()
        .then((result) => unwrap<GuaranteedPayment>(result)),
    );
  }

  createPayment(payload: CreateGuaranteedPaymentPayload): Observable<GuaranteedPayment> {
    return from(
      this.supabase
        .from('guaranteed_payments')
        .insert({ ...payload, hourly_rate: HOURLY_RATE_USD })
        .select()
        .single()
        .then((result) => unwrap<GuaranteedPayment>(result)),
    );
  }

  updatePayment(
    id: string,
    payload: UpdateGuaranteedPaymentPayload,
  ): Observable<GuaranteedPayment> {
    return from(
      this.supabase
        .from('guaranteed_payments')
        .update(payload)
        .eq('id', id)
        .select()
        .single()
        .then((result) => unwrap<GuaranteedPayment>(result)),
    );
  }

  markReimbursed(ids: string[]): Observable<void> {
    if (ids.length === 0) return from(Promise.resolve());
    return from(
      this.supabase
        .from('guaranteed_payments')
        .update({ reimbursed_at: new Date().toISOString().slice(0, 10), reimbursed_via: 'manual' })
        .in('id', ids)
        .then(({ error }) => {
          if (error) throw error;
        }),
    );
  }

  hardDeletePayment(id: string): Observable<void> {
    return from(this.supabase.from('guaranteed_payments').delete().eq('id', id).then(unwrapVoid));
  }

  getAllPaymentsHistory(): Observable<GuaranteedPayment[]> {
    return from(
      fetchAllRows<GuaranteedPayment>((fromRow, toRow) =>
        this.supabase
          .from('guaranteed_payments')
          .select('*')
          .eq('is_active', true)
          .order('work_date', { ascending: false })
          .range(fromRow, toRow),
      ),
    );
  }

  getRecentPayments(limit = 5): Observable<GuaranteedPayment[]> {
    return from(
      this.supabase
        .from('guaranteed_payments')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(limit)
        .then((result) => unwrapList<GuaranteedPayment>(result)),
    );
  }

  getMonthlyHours(year: number, month: number): Observable<number> {
    const { start, end } = monthRange(year, month);
    return from(
      this.supabase.auth.getUser().then(async ({ data: { user } }) => {
        if (!user) return 0;
        const rows = await fetchAllRows<{ hours_billed: number }>((fromRow, toRow) =>
          this.supabase
            .from('guaranteed_payments')
            .select('hours_billed')
            .eq('is_active', true)
            .eq('created_by', user.id)
            .neq('status', 'rejected')
            .gte('work_date', start)
            .lte('work_date', end)
            .range(fromRow, toRow),
        );
        return rows.reduce((sum, row) => sum + Number(row.hours_billed), 0);
      }),
    );
  }
}
