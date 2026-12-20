import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { PropertyCardComponent } from './property-card/property-card.component';
import { PropertyFormComponent } from './property-form/property-form.component';
import {
  Property,
  PropertyWithOccupancy,
  PropertyService,
} from '../../core/services/property.service';
import { RoleService } from '../../core/role/role.service';
import { StorageService } from '../../core/services/storage.service';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';

@Component({
  selector: 'app-properties-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadErrorComponent, NgIconComponent, PropertyCardComponent, PropertyFormComponent],
  styles: `
    .page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.75rem;
      padding: 1.5rem 1.5rem 0;
    }

    h1 {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--ink);
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.625rem;
    }

    .filter-row {
      display: flex;
      gap: 0.5rem;
      padding: 1rem 1.5rem 0;
    }

    .filter-btn {
      padding: 0.375rem 0.875rem;
      border-radius: 9999px;
      border: 1px solid var(--line);
      background: var(--card);
      font-size: 0.875rem;
      font-weight: 500;
      cursor: pointer;
      color: var(--ink);
      transition: all 0.15s;

      &:hover {
        background: var(--brand-soft);
      }

      &.active {
        background: var(--ink);
        color: #fff;
        border-color: var(--ink);
      }
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 1rem;
      padding: 1rem 1.5rem 4rem;
    }

    .btn-add {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: var(--brand-700);
      color: #fff;
      border: none;
      border-radius: 999px;
      font-size: 0.9375rem;
      font-weight: 650;
      cursor: pointer;
      transition: background 0.15s;

      &:hover {
        background: var(--brand-600);
      }
    }

    .empty-state {
      grid-column: 1 / -1;
      text-align: center;
      padding: 3rem 1rem;
      color: var(--muted);
    }

    .loading {
      grid-column: 1 / -1;
      text-align: center;
      padding: 3rem 1rem;
      color: var(--muted);
    }

    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgb(0 0 0 / 0.4);
      z-index: 100;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    }

    .modal {
      background: #fff;
      border-radius: var(--radius);
      padding: 1.5rem;
      width: 100%;
      max-width: 600px;
      max-height: 90vh;
      overflow-y: auto;
    }

    .modal h2 {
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
    <div class="page-header">
      <div>
        <h1 class="dhh-page-title">Our houses</h1>
        <p class="dhh-page-sub">
          Tap a house to see who's renting it, what it rents for, and everything that's happened
          there.
        </p>
      </div>
      <div class="header-actions">
        @if (canManage()) {
          <button class="btn-add" (click)="openCreate()">
            <ng-icon name="heroPlus" size="16" />
            Add a house
          </button>
        }
      </div>
    </div>

    <div class="filter-row">
      <button class="filter-btn" [class.active]="filter() === 'all'" (click)="filter.set('all')">
        All {{ allProperties().length }}
      </button>
      <button
        class="filter-btn"
        [class.active]="filter() === 'occupied'"
        (click)="filter.set('occupied')"
      >
        Rented
      </button>
      <button
        class="filter-btn"
        [class.active]="filter() === 'vacant'"
        (click)="filter.set('vacant')"
      >
        Vacant
      </button>
      @for (city of cities(); track city) {
        <button class="filter-btn" [class.active]="filter() === city" (click)="filter.set(city)">
          {{ city }}
        </button>
      }
    </div>

    <div class="grid">
      @if (loading()) {
        <p class="loading">Loading our houses…</p>
      } @else if (visible().length === 0) {
        <p class="empty-state">No houses match that filter.</p>
      } @else {
        @for (p of visible(); track p.id) {
          <app-property-card [property]="p" [signedPhotoUrl]="signedUrls()[p.id] || null" />
        }
      }
    </div>

    @if (showForm()) {
      <div class="modal-backdrop" (click)="closeForm()">
        <div class="modal" (click)="$event.stopPropagation()">
          <h2>Add a house</h2>
          <app-property-form
            [newId]="pendingId()"
            (saved)="onSaved($event)"
            (cancelled)="closeForm()"
          />
        </div>
      </div>
    }
  `,
})
export class PropertiesPage implements OnInit {
  private readonly propertyService = inject(PropertyService);
  private readonly storageService = inject(StorageService);
  private readonly roles = inject(RoleService);
  private readonly title = inject(Title);
  private readonly route = inject(ActivatedRoute);

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly filter = signal<string>('all');
  readonly allProperties = signal<PropertyWithOccupancy[]>([]);
  readonly signedUrls = signal<Record<string, string>>({});
  readonly showForm = signal(false);
  readonly pendingId = signal<string | null>(null);

  canManage(): boolean {
    return this.roles.isManagerOrAbove();
  }

  cities(): string[] {
    return [
      ...new Set(
        this.allProperties()
          .map((p) => p.city)
          .filter((c): c is string => !!c),
      ),
    ].sort();
  }

  visible(): PropertyWithOccupancy[] {
    const f = this.filter();
    const all = this.allProperties();
    if (f === 'occupied') return all.filter((p) => p.isOccupied);
    if (f === 'vacant') return all.filter((p) => !p.isOccupied);
    if (f !== 'all') return all.filter((p) => p.city === f);
    return all;
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.load();
  }

  ngOnInit(): void {
    this.title.setTitle('Our houses – DHH');
    const filterParam = this.route.snapshot.queryParamMap.get('filter');
    if (filterParam === 'occupied' || filterParam === 'vacant') {
      this.filter.set(filterParam);
    }
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.propertyService.getProperties().subscribe({
      next: (props) => {
        this.allProperties.set(props);
        this.loading.set(false);
        const withCovers = props.filter((p) => p.cover_photo_url);
        if (withCovers.length > 0) {
          this.storageService
            .getSignedUrls(
              'property-photos',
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
