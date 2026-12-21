import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { fetchAllRows } from './fetch-all';
import { unwrap, unwrapVoid } from './unwrap';

export interface PropertyMarketValue {
  id: string;
  property_id: string;
  value_date: string;
  market_value: number;
  source: 'zillow' | 'appraisal' | 'county_assessor' | 'manual' | 'other';
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateMarketValueData {
  property_id: string;
  value_date: string;
  market_value: number;
  source: PropertyMarketValue['source'];
  notes?: string | null;
}

export type UpdateMarketValueData = Partial<
  Pick<CreateMarketValueData, 'value_date' | 'market_value' | 'source' | 'notes'>
>;

@Injectable({ providedIn: 'root' })
export class PropertyMarketValueService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  getForProperty(propertyId: string): Observable<PropertyMarketValue[]> {
    return from(
      fetchAllRows<PropertyMarketValue>((fromRow, toRow) =>
        this.supabase
          .from('property_market_values')
          .select('*')
          .eq('property_id', propertyId)
          .order('value_date', { ascending: false })
          .range(fromRow, toRow),
      ),
    );
  }

  create(data: CreateMarketValueData): Observable<PropertyMarketValue> {
    return from(
      this.supabase
        .from('property_market_values')
        .insert(data)
        .select()
        .single()
        .then((result) => unwrap<PropertyMarketValue>(result)),
    );
  }

  update(id: string, data: UpdateMarketValueData): Observable<PropertyMarketValue> {
    return from(
      this.supabase
        .from('property_market_values')
        .update(data)
        .eq('id', id)
        .select()
        .single()
        .then((result) => unwrap<PropertyMarketValue>(result)),
    );
  }

  delete(id: string): Observable<void> {
    return from(
      this.supabase.from('property_market_values').delete().eq('id', id).then(unwrapVoid),
    );
  }
}
