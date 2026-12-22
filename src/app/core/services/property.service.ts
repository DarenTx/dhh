import { inject, Injectable } from '@angular/core';
import { forkJoin, from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { PropertyMarketValue } from './property-market-value.service';
import { fetchAllRows } from './fetch-all';
import { unwrap, unwrapList } from './unwrap';

export interface Property {
  id: string;
  address_line1: string;
  city: string | null;
  state: string | null;
  zip: string | null;
  year_built: number | null;
  square_footage: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  /** Storage path in the property-photos bucket, not a URL (DB column name). */
  cover_photo_url: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PropertySummary extends Property {
  isOccupied: boolean;
  latestMarketValue: PropertyMarketValue | null;
  monthlyRent: number | null;
}

export type CreatePropertyData = Pick<
  Property,
  | 'address_line1'
  | 'city'
  | 'state'
  | 'zip'
  | 'year_built'
  | 'square_footage'
  | 'bedrooms'
  | 'bathrooms'
  | 'cover_photo_url'
>;

export type UpdatePropertyData = Partial<CreatePropertyData>;

@Injectable({ providedIn: 'root' })
export class PropertyService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  /**
   * Current houses by default. Past houses (sold/inactive, is_active
   * false) stay out of the main UI and every picker; only the Houses
   * page's "Past houses" filter asks for them, so their history stays
   * reachable without cluttering day-to-day lists.
   */
  getProperties(includePast = false): Observable<PropertySummary[]> {
    let query = this.supabase.from('properties').select('*').order('address_line1');
    if (!includePast) query = query.eq('is_active', true);
    const properties$ = from(query.then((result) => unwrapList<Property>(result)));

    const occupiedIds$ = from(
      this.supabase
        .from('leases')
        .select('property_id, monthly_rent')
        .eq('is_active', true)
        .eq('status', 'active')
        .then((result) => {
          const rows = unwrapList<{ property_id: string; monthly_rent: number }>(result);
          return {
            occupied: new Set(rows.map((l) => l.property_id)),
            rentMap: new Map(rows.map((l) => [l.property_id, l.monthly_rent])),
          };
        }),
    );

    const latestValues$ = from(
      fetchAllRows<PropertyMarketValue>((fromRow, toRow) =>
        this.supabase
          .from('property_market_values')
          .select('*')
          .order('value_date', { ascending: false })
          .range(fromRow, toRow),
      ).then((data) => {
        const map = new Map<string, PropertyMarketValue>();
        // Headline value prefers market estimates (Zillow/appraisal) over
        // county assessor tax values, which run low; assessor is fallback.
        for (const row of data) {
          if (row.source === 'county_assessor') continue;
          if (!map.has(row.property_id)) map.set(row.property_id, row);
        }
        for (const row of data) {
          if (!map.has(row.property_id)) map.set(row.property_id, row);
        }
        return map;
      }),
    );

    return forkJoin([properties$, occupiedIds$, latestValues$]).pipe(
      map(([properties, { occupied, rentMap }, latestMap]) =>
        properties.map((p) => ({
          ...p,
          isOccupied: occupied.has(p.id),
          latestMarketValue: latestMap.get(p.id) ?? null,
          monthlyRent: rentMap.get(p.id) ?? null,
        })),
      ),
    );
  }

  getProperty(id: string): Observable<PropertySummary> {
    const property$ = from(
      this.supabase
        .from('properties')
        .select('*')
        .eq('id', id)
        .single()
        .then((result) => unwrap<Property>(result)),
    );

    const occupied$ = from(
      this.supabase
        .from('leases')
        .select('monthly_rent')
        .eq('property_id', id)
        .eq('is_active', true)
        .eq('status', 'active')
        .limit(1)
        .then((result) => {
          const rows = unwrapList<{ monthly_rent: number }>(result);
          return { isOccupied: rows.length > 0, monthlyRent: rows[0]?.monthly_rent ?? null };
        }),
    );

    const latestValue$ = from(
      this.supabase
        .from('property_market_values')
        .select('*')
        .eq('property_id', id)
        .order('value_date', { ascending: false })
        .then((result) => {
          const rows = unwrapList<PropertyMarketValue>(result);
          // Headline value prefers market estimates over county assessor tax values.
          return rows.find((r) => r.source !== 'county_assessor') ?? rows[0] ?? null;
        }),
    );

    return forkJoin([property$, occupied$, latestValue$]).pipe(
      map(([property, { isOccupied, monthlyRent }, latestMarketValue]) => ({
        ...property,
        isOccupied,
        latestMarketValue,
        monthlyRent,
      })),
    );
  }

  createProperty(id: string, data: CreatePropertyData): Observable<Property> {
    return from(
      this.supabase
        .from('properties')
        .insert({ id, ...data })
        .select()
        .single()
        .then((result) => unwrap<Property>(result)),
    );
  }

  updateProperty(id: string, data: UpdatePropertyData): Observable<Property> {
    return from(
      this.supabase
        .from('properties')
        .update(data)
        .eq('id', id)
        .select()
        .single()
        .then((result) => unwrap<Property>(result)),
    );
  }
}
