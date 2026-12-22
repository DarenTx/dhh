import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { PropertyCardComponent } from './property-card/property-card.component';
import { PropertyFormComponent } from './property-form/property-form.component';
import { Property, PropertySummary, PropertyService } from '../../core/services/property.service';
import { RoleService } from '../../core/role/role.service';
import { PropertyStorageService } from '../../core/services/property-storage.service';
import { BUCKETS } from '../../core/services/storage-primitives';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/ui/button.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { Lease, LeaseService } from '../../core/services/lease.service';
import { computeVacancy } from '../../shared/vacancy';
import { todayIso } from '../../shared/format';

export type HouseFilter = 'all' | 'occupied' | 'vacant' | 'past';

/**
 * Past houses (sold/inactive) only appear under their own filter; every
 * other filter is current houses only, so a sold house never counts as
 * vacant or inflates the house count.
 */
export function filterHouses<T extends { is_active: boolean; isOccupied: boolean }>(
  houses: T[],
  filter: HouseFilter,
): T[] {
  if (filter === 'past') return houses.filter((h) => !h.is_active);
  const current = houses.filter((h) => h.is_active);
  if (filter === 'occupied') return current.filter((h) => h.isOccupied);
  if (filter === 'vacant') return current.filter((h) => !h.isOccupied);
  return current;
}

@Component({
  selector: 'app-properties-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    ModalComponent,
    LoadErrorComponent,
    NgIconComponent,
    PropertyCardComponent,
    PropertyFormComponent,
  ],
  styles: `
    .page-header {
      padding: 1.5rem 1.5rem 0;
      margin-bottom: 0;
    }

    .filter-row {
      display: flex;
      gap: 0.5rem;
      padding: 1rem 1.5rem 0;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 1rem;
      padding: 1rem 1.5rem 4rem;
    }

    .empty-state {
      grid-column: 1 / -1;
    }

    .loading {
      grid-column: 1 / -1;
      text-align: center;
      padding: 3rem 1rem;
      color: var(--muted);
    }

    h2 {
      margin: 0 0 1.25rem;
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--ink);
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="your houses" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <app-page-header
      class="page-header"
      title="Our houses"
      subtitle="Tap a house to see who's renting it, what it rents for, and everything that's happened there."
    >
      @if (canManage()) {
        <button app-button variant="primary" (click)="openCreate()">
          <ng-icon name="heroPlus" size="16" />
          Add a house
        </button>
      }
    </app-page-header>

    <div class="filter-row">
      <button app-button variant="chip" [active]="filter() === 'all'" (click)="filter.set('all')">
        All {{ currentProperties().length }}
      </button>
      <button
        app-button
        variant="chip"
        [active]="filter() === 'occupied'"
        (click)="filter.set('occupied')"
      >
        Rented
      </button>
      <button
        app-button
        variant="chip"
        [active]="filter() === 'vacant'"
        (click)="filter.set('vacant')"
      >
        Vacant
      </button>
      @if (pastProperties().length > 0) {
        <button
          app-button
          variant="chip"
          [active]="filter() === 'past'"
          (click)="filter.set('past')"
        >
          Past houses {{ pastProperties().length }}
        </button>
      }
    </div>

    <div class="grid">
      @if (loading()) {
        <p class="loading">Loading our houses…</p>
      } @else if (visible().length === 0) {
        <app-empty-state class="empty-state" message="No houses match that filter." />
      } @else {
        @for (p of visible(); track p.id) {
          <app-property-card
            [property]="p"
            [signedPhotoUrl]="signedUrls()[p.id] || null"
            [vacancyDays]="vacancyDays()[p.id] ?? null"
          />
        }
      }
    </div>

    @if (showForm()) {
      <app-modal label="Property form" maxWidth="600px" radius="large" (closed)="closeForm()">
        <h2>Add a house</h2>
        <app-property-form
          [newId]="pendingId()"
          (saved)="onSaved($event)"
          (cancelled)="closeForm()"
        />
      </app-modal>
    }
  `,
})
export class PropertiesPage implements OnInit {
  private readonly propertyService = inject(PropertyService);
  private readonly leaseService = inject(LeaseService);
  private readonly storageService = inject(PropertyStorageService);
  private readonly roles = inject(RoleService);
  private readonly title = inject(Title);
  private readonly route = inject(ActivatedRoute);

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly filter = signal<HouseFilter>('all');
  readonly allProperties = signal<PropertySummary[]>([]);
  readonly leases = signal<Lease[]>([]);

  /** Houses we still own; past (sold/inactive) houses hide behind their filter. */
  readonly currentProperties = computed(() => this.allProperties().filter((p) => p.is_active));
  readonly pastProperties = computed(() => this.allProperties().filter((p) => !p.is_active));

  /** Days vacant per house id, for the card badge. */
  readonly vacancyDays = computed(() => {
    const today = todayIso();
    const map: Record<string, number> = {};
    for (const property of this.currentProperties()) {
      if (property.isOccupied) continue;
      const info = computeVacancy(property.id, this.leases(), [], [], today);
      if (info?.days !== null && info?.days !== undefined) map[property.id] = info.days;
    }
    return map;
  });
  readonly signedUrls = signal<Record<string, string>>({});
  readonly showForm = signal(false);
  readonly pendingId = signal<string | null>(null);

  readonly canManage = this.roles.canManage;

  visible(): PropertySummary[] {
    return filterHouses(this.allProperties(), this.filter());
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.load();
  }

  ngOnInit(): void {
    this.title.setTitle('Our houses – DHH');
    const filterParam = this.route.snapshot.queryParamMap.get('filter');
    if (filterParam === 'occupied' || filterParam === 'vacant' || filterParam === 'past') {
      this.filter.set(filterParam);
    }
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.leaseService.getAllLeases().subscribe({
      next: (leases) => this.leases.set(leases),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
    this.propertyService.getProperties(true).subscribe({
      next: (props) => {
        this.allProperties.set(props);
        this.loading.set(false);
        const withCovers = props.filter((p) => p.cover_photo_url);
        if (withCovers.length > 0) {
          this.storageService
            .getSignedUrls(
              BUCKETS.propertyPhotos,
              withCovers.map((p) => p.cover_photo_url!),
            )
            .subscribe({
              next: (urls) => {
                const map: Record<string, string> = {};
                withCovers.forEach((p, i) => (map[p.id] = urls[i]));
                this.signedUrls.set(map);
              },
              error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
            });
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  openCreate(): void {
    this.pendingId.set(crypto.randomUUID());
    this.showForm.set(true);
  }

  closeForm(): void {
    this.showForm.set(false);
    this.pendingId.set(null);
  }

  onSaved(property: Property): void {
    this.allProperties.update((prev) => {
      const idx = prev.findIndex((p) => p.id === property.id);
      const withOccupancy = {
        ...property,
        isOccupied: false,
        latestMarketValue: null,
        monthlyRent: null,
      };
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...prev[idx], ...property };
        return updated;
      }
      return [...prev, withOccupancy].sort((a, b) =>
        a.address_line1.localeCompare(b.address_line1),
      );
    });
    this.closeForm();
  }
}
