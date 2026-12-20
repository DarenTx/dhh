import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { from, map, Observable, switchMap } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import {
  Inspection,
  InspectionRoom,
  InspectionType,
  InspectionWithRollup,
  generateRooms,
} from '../../features/inspections/inspection.types';

@Injectable({ providedIn: 'root' })
export class InspectionService {
  private readonly supabase = inject<SupabaseClient>(SUPABASE_CLIENT);

  getInspectionsForProperty(propertyId: string): Observable<InspectionWithRollup[]> {
    return from(
      this.supabase
        .from('inspections')
        .select('*')
        .eq('property_id', propertyId)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []).map((row: any) => ({
            ...row,
            photoCount: 0,
            flaggedCount: 0,
            coverPhotoUrl: null,
          })) as InspectionWithRollup[];
        }),
    ).pipe(
      switchMap((inspections) => {
        if (inspections.length === 0) return from(Promise.resolve(inspections));
        const ids = inspections.map((i) => i.id);
        return from(
          this.supabase
            .from('inspection_photos')
            .select('id, inspection_id, storage_path, is_flagged')
            .in('inspection_id', ids)
            .then(({ data: allPhotos, error: allErr }) => {
              if (allErr) throw allErr;

              const photoMap = new Map<string, number>();
              const flaggedMap = new Map<string, number>();
              const coverPathMap = new Map<string, string>();
              for (const row of allPhotos ?? []) {
                const iid = (row as any).inspection_id as string;
                photoMap.set(iid, (photoMap.get(iid) ?? 0) + 1);
                if ((row as any).is_flagged) {
                  flaggedMap.set(iid, (flaggedMap.get(iid) ?? 0) + 1);
                }
                const photoId = (row as any).id as string;
                const storagePath = (row as any).storage_path as string;
                const inspection = inspections.find((insp) => insp.id === iid);
                if (inspection?.cover_photo_id === photoId && storagePath) {
                  coverPathMap.set(iid, storagePath);
                }
              }

              const withCounts = inspections.map((insp) => ({
                ...insp,
                photoCount: photoMap.get(insp.id) ?? 0,
                flaggedCount: flaggedMap.get(insp.id) ?? 0,
                coverPhotoUrl: null,
              }));

              const coverPaths = withCounts
                .map((insp) => coverPathMap.get(insp.id) ?? null)
                .filter((path): path is string => !!path);

              if (coverPaths.length === 0) {
                return withCounts;
              }

              return this.supabase.storage
                .from('inspection-photos')
                .createSignedUrls(coverPaths, 3600)
                .then(({ data: signed, error: signedErr }) => {
                  if (signedErr) throw signedErr;
                  const urlMap = new Map<string, string>();
                  coverPaths.forEach((path, index) => {
                    const signedUrl = signed?.[index]?.signedUrl;
                    if (signedUrl) urlMap.set(path, signedUrl);
                  });

                  return withCounts.map((insp) => ({
                    ...insp,
                    coverPhotoUrl: urlMap.get(coverPathMap.get(insp.id) ?? '') ?? null,
                  }));
                });
            }),
        );
      }),
    );
  }

  getInspection(id: string): Observable<Inspection> {
    return from(
      this.supabase
        .from('inspections')
        .select('*')
        .eq('id', id)
        .single()
        .then(({ data, error }) => {
          if (error) throw error;
          return data as Inspection;
        }),
    );
  }

  getInspectionWithRooms(
    id: string,
  ): Observable<{ inspection: Inspection; rooms: InspectionRoom[] }> {
    return from(
      this.supabase
        .from('inspections')
        .select('*, inspection_rooms(*)')
        .eq('id', id)
        .single()
        .then(({ data, error }) => {
          if (error) throw error;
          const { inspection_rooms, ...rest } = data as any;
          const rooms = ((inspection_rooms as InspectionRoom[]) ?? []).sort(
            (a, b) => a.sort_order - b.sort_order,
          );
          return { inspection: rest as Inspection, rooms };
        }),
    );
  }

  createInspection(
    propertyId: string,
    leaseId: string | null,
    title: string,
    type: InspectionType,
    bedrooms: number | null,
    bathrooms: number | null,
  ): Observable<Inspection> {
    return from(
      this.supabase
        .from('inspections')
        .insert({ property_id: propertyId, lease_id: leaseId, title, inspection_type: type })
        .select()
        .single()
        .then(({ data, error }) => {
          if (error) throw error;
          return data as Inspection;
        }),
    ).pipe(
      switchMap((inspection) =>
        this.createRoomsForInspection(inspection.id, propertyId, bedrooms, bathrooms).pipe(
          switchMap(() => from(Promise.resolve(inspection))),
        ),
      ),
    );
  }

  createRoomsForInspection(
    inspectionId: string,
    propertyId: string,
    bedrooms: number | null,
    bathrooms: number | null,
  ): Observable<void> {
    const standard = generateRooms(bedrooms, bathrooms);
    const maxStandardOrder = standard[standard.length - 1]?.sort_order ?? 0;
    return from(
      this.supabase
        .from('property_room_templates')
        .select('display_name, sort_order')
        .eq('property_id', propertyId)
        .order('sort_order', { ascending: true })
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []) as { display_name: string; sort_order: number }[];
        }),
    ).pipe(
      switchMap((templates) => {
        const customRooms = templates.map((t, i) => ({
          inspection_id: inspectionId,
          room_type: toRoomTypeSlug(t.display_name),
          display_name: t.display_name,
          sort_order: maxStandardOrder + i + 1,
        }));
        const rooms = [
          ...standard.map((r) => ({ inspection_id: inspectionId, ...r })),
          ...customRooms,
        ];
        return from(
          this.supabase
            .from('inspection_rooms')
            .upsert(rooms, { onConflict: 'inspection_id,room_type', ignoreDuplicates: true })
            .then(({ error }) => {
              if (error) throw error;
            }),
        );
      }),
    );
  }

  addRoomToInspection(
    inspectionId: string,
    propertyId: string,
    displayName: string,
    afterSortOrder: number,
  ): Observable<InspectionRoom> {
    const room_type = toRoomTypeSlug(displayName);
    return from(
      this.supabase
        .from('inspection_rooms')
        .insert({
          inspection_id: inspectionId,
          room_type,
          display_name: displayName,
          sort_order: afterSortOrder,
        })
        .select()
        .single()
        .then(({ data, error }) => {
          if (error) throw error;
          return data as InspectionRoom;
        }),
    ).pipe(
      switchMap((room) =>
        from(
          this.supabase
            .from('property_room_templates')
            .upsert(
              { property_id: propertyId, display_name: displayName, sort_order: afterSortOrder },
              { onConflict: 'property_id,display_name', ignoreDuplicates: true },
            )
            .then(({ error }) => {
              if (error) throw error;
            }),
        ).pipe(map(() => room)),
      ),
    );
  }

  updateInspection(
    id: string,
    patch: Partial<Pick<Inspection, 'title' | 'inspection_type' | 'cover_photo_id'>>,
  ): Observable<Inspection> {
    return from(
      this.supabase
        .from('inspections')
        .update(patch)
        .eq('id', id)
        .select()
        .single()
        .then(({ data, error }) => {
          if (error) throw error;
          return data as Inspection;
        }),
    );
  }

  endInspection(_id: string): Observable<void> {
    return from(Promise.resolve());
  }

  setCoverPhoto(inspectionId: string, photoId: string): Observable<void> {
    return from(
      this.supabase
        .from('inspections')
        .update({ cover_photo_id: photoId })
        .eq('id', inspectionId)
        .then(({ error }) => {
          if (error) throw error;
        }),
    );
  }

  softDeleteInspection(id: string, deletedBy: string): Observable<void> {
    return from(
      this.supabase
        .from('inspections')
        .update({ is_active: false, deleted_at: new Date().toISOString(), deleted_by: deletedBy })
        .eq('id', id)
        .then(({ error }) => {
          if (error) throw error;
        }),
    );
  }

  /** Fetches all photo storage paths, deletes from bucket, then hard-deletes the DB row (cascade handles children). */
  hardDeleteInspection(
    id: string,
    deleteStorageFn: (paths: string[]) => Observable<void>,
  ): Observable<void> {
    return from(
      this.supabase
        .from('inspection_photos')
        .select('storage_path')
        .eq('inspection_id', id)
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []).map((r: any) => r.storage_path as string);
        }),
    ).pipe(
      switchMap((paths) => {
        const storageDel = paths.length > 0 ? deleteStorageFn(paths) : from(Promise.resolve());
        return storageDel.pipe(
          switchMap(() =>
            from(
              this.supabase
                .from('inspections')
                .delete()
                .eq('id', id)
                .then(({ error }) => {
                  if (error) throw error;
                }),
            ),
          ),
        );
      }),
    );
  }
}

/** Converts a display name to a stable room_type slug, e.g. "Back Porch" → "custom_back_porch" */
function toRoomTypeSlug(displayName: string): string {
  return (
    'custom_' +
    displayName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
  );
}
