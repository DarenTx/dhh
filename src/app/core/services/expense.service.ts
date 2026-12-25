import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { fetchAllRows } from './fetch-all';
import { unwrap, unwrapList, unwrapVoid } from './unwrap';
import { todayIso } from '../../shared/format';

export interface Expense {
  id: string;
  date: string;
  amount: number;
  /** Short label for lists/feeds; null on rows from older clients. */
  title: string | null;
  /** Full audit trail; shown on the detail page / behind a tap. */
  description: string;
  irs_category_id: number;
  subcategory_id: string;
  property_id: string | null;
  /** Set only on mileage log entries; null on ordinary expenses. */
  miles: number | null;
  /** IRS rate snapshotted at log time (dollars per mile). */
  mileage_rate: number | null;
  status: 'pending' | 'approved' | 'rejected';
  reimbursed_at: string | null;
  reimbursed_via: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseWithCategory extends Expense {
  irs_expense_categories: { id: number; name: string } | null;
  expense_subcategories: { id: string; name: string } | null;
  properties: { id: string; address_line1: string } | null;
}

export interface CreateExpensePayload {
  date: string;
  amount: number;
  /** Required in new code so lists never show the audit trail. */
  title: string;
  /** Full audit trail; shown on the detail page / behind a tap. */
  description: string;
  irs_category_id: number;
  subcategory_id: string;
  property_id?: string;
  miles?: number;
  mileage_rate?: number;
}

export interface UpdateExpensePayload {
  date?: string;
  amount?: number;
  title?: string | null;
  description?: string;
  irs_category_id?: number;
  subcategory_id?: string;
  property_id?: string | null;
  miles?: number | null;
  mileage_rate?: number | null;
}

@Injectable({ providedIn: 'root' })
export class ExpenseService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  getAllExpenses(): Observable<ExpenseWithCategory[]> {
    return from(
      fetchAllRows<ExpenseWithCategory>((fromRow, toRow) =>
        this.supabase
          .from('expenses')
          .select(
            '*, irs_expense_categories(id, name), expense_subcategories(id, name), properties(id, address_line1)',
          )
          .eq('is_active', true)
          .order('date', { ascending: false })
          .range(fromRow, toRow),
      ),
    );
  }

  getExpense(id: string): Observable<ExpenseWithCategory> {
    return from(
      this.supabase
        .from('expenses')
        .select(
          '*, irs_expense_categories(id, name), expense_subcategories(id, name), properties(id, address_line1)',
        )
        .eq('id', id)
        .single()
        .then((result) => unwrap<ExpenseWithCategory>(result)),
    );
  }

  createExpense(payload: CreateExpensePayload): Observable<Expense> {
    return from(
      this.supabase
        .from('expenses')
        .insert({ ...payload, status: 'approved' })
        .select()
        .single()
        .then((result) => unwrap<Expense>(result)),
    );
  }

  updateExpense(id: string, payload: UpdateExpensePayload): Observable<Expense> {
    return from(
      this.supabase
        .from('expenses')
        .update(payload)
        .eq('id', id)
        .select()
        .single()
        .then((result) => unwrap<Expense>(result)),
    );
  }

  hardDeleteExpense(id: string): Observable<void> {
    return from(
      this.supabase
        .from('expense_evidence')
        .select('storage_path')
        .eq('expense_id', id)
        .then((result) => unwrapList<{ storage_path: string }>(result).map((r) => r.storage_path)),
    ).pipe(
      switchMap((paths) => {
        const storageDel =
          paths.length > 0
            ? from(this.supabase.storage.from('expense-evidence').remove(paths).then(unwrapVoid))
            : from(Promise.resolve());
        return storageDel.pipe(
          switchMap(() =>
            from(this.supabase.from('expenses').delete().eq('id', id).then(unwrapVoid)),
          ),
        );
      }),
    );
  }

  /** Every expense for one house, all years (vacancy windows cross year ends). */
  getAllExpensesForProperty(propertyId: string): Observable<ExpenseWithCategory[]> {
    return from(
      fetchAllRows<ExpenseWithCategory>((fromRow, toRow) =>
        this.supabase
          .from('expenses')
          .select(
            '*, irs_expense_categories(id, name), expense_subcategories(id, name), properties(id, address_line1)',
          )
          .eq('is_active', true)
          .eq('property_id', propertyId)
          .order('date', { ascending: false })
          .range(fromRow, toRow),
      ),
    );
  }

  markReimbursed(ids: string[]): Observable<void> {
    return from(
      this.supabase
        .from('expenses')
        .update({ reimbursed_at: todayIso(), reimbursed_via: 'manual' })
        .in('id', ids)
        .then(unwrapVoid),
    );
  }

  getRecentExpenses(limit = 5): Observable<ExpenseWithCategory[]> {
    return from(
      this.supabase
        .from('expenses')
        .select(
          '*, irs_expense_categories(id, name), expense_subcategories(id, name), properties(id, address_line1)',
        )
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(limit)
        .then((result) => unwrapList<ExpenseWithCategory>(result)),
    );
  }
}
