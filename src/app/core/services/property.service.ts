import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { forkJoin, from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { PropertyMarketValue } from './property-market-value.service';
import { fetchAllRows } from './fetch-all';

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
  cover_photo_url: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PropertyWithOccupancy extends Property {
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
  private readonly supabase = inject<SupabaseClient>(SUPABASE_CLIENT);

  getProperties(): Observable<PropertyWithOccupancy[]> {
    const properties$ = from(
      this.supabase
        .from('properties')
        .select('*')
        .eq('is_active', true)
        .order('address_line1')
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []) as Property[];
        }),
    );

    const occupiedIds$ = from(
      this.supabase
        .from('leases')
        .select('property_id, monthly_rent')
        .eq('is_active', true)
        .eq('status', 'active')
        .then(({ data, error }) => {
          if (error) throw error;
          const rows = (data ?? []) as { property_id: string; monthly_rent: number }[];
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
        for (const row of (data ?? []) as PropertyMarketValue[]) {
          if (row.source === 'county_assessor') continue;
          if (!map.has(row.property_id)) map.set(row.property_id, row);
        }
        for (const row of (data ?? []) as PropertyMarketValue[]) {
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

  getProperty(id: string): Observable<PropertyWithOccupancy> {
    const property$ = from(
      this.supabase
        .from('properties')
        .select('*')
        .eq('id', id)
        .single()
        .then(({ data, error }) => {
          if (error) throw error;
          return data as Property;
        }),
    );

    const occupied$ = from(
      this.supabase
        .from('leases')
        .select('monthly_rent')
        .eq('property_id', id)
        .eq('is_active', true)
        .eq('status', 'active')
        .limit(1)
        .then(({ data, error }) => {
          if (error) throw error;
          const rows = (data ?? []) as { monthly_rent: number }[];
          return { isOccupied: rows.length > 0, monthlyRent: rows[0]?.monthly_rent ?? null };
        }),
    );

    const latestValue$ = from(
      this.supabase
        .from('property_market_values')
        .select('*')
        .eq('property_id', id)
        .order('value_date', { ascending: false })
        .then(({ data, error }) => {
          if (error) throw error;
          const rows = (data ?? []) as PropertyMarketValue[];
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
        .then(({ data: created, error }) => {
          if (error) throw error;
          return created as Property;
        }),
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
        .then(({ data: updated, error }) => {
          if (error) throw error;
          return updated as Property;
        }),
    );
  }

  deactivateProperty(id: string): Observable<void> {
    return from(
      this.supabase
        .from('properties')
        .update({ is_active: false })
        .eq('id', id)
        .then(({ error }) => {
          if (error) throw error;
        }),
    );
  }

  getSignedCoverPhotoUrl(path: string, expirySeconds = 3600): Observable<string> {
    return from(
      this.supabase.storage
        .from('property-photos')
        .createSignedUrl(path, expirySeconds)
        .then(({ data, error }) => {
          if (error) throw error;
          return data!.signedUrl;
        }),
    );
  }
}
