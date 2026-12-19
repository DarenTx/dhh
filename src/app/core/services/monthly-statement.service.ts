import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';

export interface MonthlyStatement {
  id: string;
  property_id: string;
  period_start: string;
  rent_collected: number;
  other_income: number;
  total_income: number;
  management_fee: number;
  other_expenses: number;
  total_expenses: number;
  disbursement: number;
  source: string;
  source_detail: string | null;
  line_items: Record<string, number>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

@Injectable({ providedIn: 'root' })
export class MonthlyStatementService {
  private readonly supabase = inject<SupabaseClient>(SUPABASE_CLIENT);

  getForProperty(propertyId: string): Observable<MonthlyStatement[]> {
    return from(
      this.supabase
        .from('monthly_statements')
        .select('*')
        .eq('property_id', propertyId)
        .eq('is_active', true)
        .order('period_start', { ascending: false })
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []) as MonthlyStatement[];
        }),
    );
  }

  getAll(): Observable<MonthlyStatement[]> {
    return from(
      this.supabase
        .from('monthly_statements')
        .select('*')
        .eq('is_active', true)
        .order('period_start', { ascending: false })
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []) as MonthlyStatement[];
        }),
    );
  }
}
