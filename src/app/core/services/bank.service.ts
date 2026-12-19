import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';

export interface BankAccount {
  account_id: string;
  name: string;
  mask: string;
  available: number;
  current: number;
  updated_at: string;
}

export interface BankTransaction {
  id: string;
  date: string;
  name: string;
  merchant_name: string | null;
  /** Plaid sign: positive = money out, negative = money in. */
  amount: number;
  pending: boolean;
  category: string | null;
  account_name: string;
}

@Injectable({ providedIn: 'root' })
export class BankService {
  private readonly supabase = inject<SupabaseClient>(SUPABASE_CLIENT);

  getAccounts(): Observable<BankAccount[]> {
    return from(
      this.supabase
        .from('bank_accounts')
        .select('*')
        .order('name')
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []) as BankAccount[];
        }),
    );
  }

  getRecentTransactions(limit = 30): Observable<BankTransaction[]> {
    return from(
      this.supabase
        .from('bank_transactions')
        .select('id, date, name, merchant_name, amount, pending, category, account_name')
        .eq('is_active', true)
        .order('date', { ascending: false })
        .limit(limit)
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []) as BankTransaction[];
        }),
    );
  }
}
