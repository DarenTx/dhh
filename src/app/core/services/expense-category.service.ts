import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { unwrapList, unwrapVoid } from './unwrap';

export interface IrsCategory {
  id: number;
  name: string;
}

export interface ExpenseSubcategory {
  id: string;
  irs_category_id: number;
  name: string;
  is_active: boolean;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class ExpenseCategoryService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  getCategories(): Observable<IrsCategory[]> {
    return from(
      this.supabase
        .from('irs_expense_categories')
        .select('id, name')
        .order('id')
        .then((result) => unwrapList<IrsCategory>(result)),
    );
  }

  getSubcategories(categoryId: number): Observable<ExpenseSubcategory[]> {
    return from(
      this.supabase
        .from('expense_subcategories')
        .select('id, irs_category_id, name, is_active, created_at')
        .eq('irs_category_id', categoryId)
        .eq('is_active', true)
        .order('name')
        .then((result) => unwrapList<ExpenseSubcategory>(result)),
    );
  }

  addSubcategory(categoryId: number, name: string): Observable<void> {
    return from(
      this.supabase
        .from('expense_subcategories')
        .insert({ irs_category_id: categoryId, name })
        .then(unwrapVoid),
    );
  }

  disableSubcategory(id: string): Observable<void> {
    return from(
      this.supabase
        .from('expense_subcategories')
        .update({ is_active: false })
        .eq('id', id)
        .then(unwrapVoid),
    );
  }
}
