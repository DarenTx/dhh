import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { Tenant, TenantService } from '../../core/services/tenant.service';
import { Lease, LeaseService } from '../../core/services/lease.service';
import { RoleService } from '../../core/role/role.service';
import { NotesSectionComponent } from '../../shared/components/notes-section/notes-section.component';
import { TenantFormComponent } from '../properties/tenant-form/tenant-form.component';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';

type TabId = 'info' | 'leases' | 'notes';

const TABS: { id: TabId; label: string }[] = [
  { id: 'info', label: 'Info' },
  { id: 'leases', label: 'Lease history' },
  { id: 'notes', label: 'Notes' },
];

@Component({
  selector: 'app-tenant-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ModalComponent,
    LoadErrorComponent,
    RouterLink,
    NgIconComponent,
    NotesSectionComponent,
    TenantFormComponent,
  ],
  styles: `
    .breadcrumb {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 1rem 1.5rem 0;
      font-size: 0.875rem;
      color: var(--slate-500);

      a {
        color: var(--blue-700);
        text-decoration: none;
        &:hover {
          text-decoration: underline;
        }
      }
    }

    .header {
      padding: 0.75rem 1.5rem 0;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    h1 {
      margin: 0;
      font-size: 1.375rem;
      font-weight: 700;
      color: var(--slate-800);
    }

    .tab-bar {
      display: flex;
      gap: 0;
      border-bottom: 1px solid var(--slate-200);
      padding: 0 1.5rem;
      margin-top: 1rem;
      overflow-x: auto;
    }

    .tab-btn {
      padding: 0.625rem 1rem;
      background: none;
      border: none;
      border-bottom: 2px solid transparent;
      font-size: 0.9375rem;
      font-weight: 500;
      color: var(--slate-500);
      cursor: pointer;
      white-space: nowrap;
      transition:
        color 0.15s,
        border-color 0.15s;
      margin-bottom: -1px;

      &:hover {
        color: var(--slate-800);
      }
      &.active {
        color: var(--blue-700);
        border-bottom-color: var(--blue-700);
      }
    }

    .tab-content {
      padding: 1.5rem;
      padding-bottom: 4rem;
    }

    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem 2rem;
      max-width: 480px;
    }

    @media (max-width: 400px) {
      .info-grid {
        grid-template-columns: 1fr;
      }
    }

    .detail-label {
      font-size: 0.8125rem;
      color: var(--slate-600);
      margin: 0;
    }
    .detail-value {
      font-size: 1rem;
      color: var(--slate-800);
      margin: 0;
      font-weight: 500;
    }

    .lease-card {
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.5rem;
      padding: 1rem;
      margin-bottom: 0.75rem;
    }

    .lease-card h3 {
      margin: 0 0 0.5rem;
      font-size: 1rem;
      font-weight: 600;
      color: var(--slate-800);
    }
    .lease-meta {
      font-size: 0.875rem;
      color: var(--slate-500);
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.5rem;
    }

    .btn-primary {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: var(--blue-700);
      color: var(--white);
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;

      &:hover {
        background: var(--blue-800);
      }
    }

    .empty {
      color: var(--slate-600);
    }
    .loading {
      color: var(--slate-500);
    }

    h2 {
      margin: 0 0 1.25rem;
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--slate-800);
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="this tenant" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <nav class="breadcrumb">
      <a routerLink="/tenants">Tenants</a>
      <span>/</span>
      <span>{{ tenant() ? tenant()!.first_name + ' ' + tenant()!.last_name : 'Loading…' }}</span>
    </nav>

    @if (loading()) {
      <p style="padding: 2rem 1.5rem; color: var(--slate-500);">Loading…</p>
    } @else if (!tenant()) {
      <p style="padding: 2rem 1.5rem; color: var(--danger);">Tenant not found.</p>
    } @else {
      <div class="header">
        <h1>{{ tenant()!.first_name }} {{ tenant()!.last_name }}</h1>
        @if (canManage()) {
          <button class="btn-primary" (click)="showForm.set(true)">
            <ng-icon name="heroPencilSquare" size="16" />
            Edit
          </button>
        }
      </div>

      <div class="tab-bar">
        @for (tab of tabs; track tab.id) {
          <button
            class="tab-btn"
            [class.active]="activeTab() === tab.id"
            (click)="activeTab.set(tab.id)"
          >
            {{ tab.label }}
          </button>
        }
      </div>

      <div class="tab-content">
        @switch (activeTab()) {
          @case ('info') {
            <div class="info-grid">
              @if (canViewTenantContact()) {
                @if (tenant()!.email) {
                  <div>
                    <p class="detail-label">Email</p>
                    <p class="detail-value">{{ tenant()!.email }}</p>
                  </div>
                }
                @if (tenant()!.phone) {
                  <div>
                    <p class="detail-label">Phone</p>
                    <p class="detail-value">{{ tenant()!.phone }}</p>
                  </div>
                }
              } @else {
                <p style="color:var(--slate-600);font-size:0.875rem;">
                  Contact details are visible to managers only.
                </p>
              }
            </div>
          }

          @case ('leases') {
            @if (leasesLoading()) {
              <p class="loading">Loading lease history…</p>
            } @else if (leases().length === 0) {
              <p class="empty">No lease history.</p>
            } @else {
              @for (lease of leases(); track lease.id) {
                <div class="lease-card">
                  <h3>
                    <a [routerLink]="['/properties', lease.property_id]">
                      {{ lease.property_id }}
                    </a>
                    — {{ lease.status }}
                  </h3>
                  <div class="lease-meta">
                    <span>Start: {{ lease.start_date }}</span>
                    @if (lease.end_date) {
                      <span>End: {{ lease.end_date }}</span>
                    }
                  </div>
                </div>
              }
            }
          }

          @case ('notes') {
            @if (tenant()) {
              <app-notes-section entityType="tenant" [entityId]="tenant()!.id" />
            }
          }
        }
      </div>
    }

    @if (showForm() && tenant()) {
      <app-modal label="Form" maxWidth="480px" (closed)="showForm.set(false)">
        <h2>Edit tenant</h2>
        <app-tenant-form
          [tenant]="tenant()"
          (saved)="onTenantSaved($event)"
          (cancelled)="showForm.set(false)"
        />
      </app-modal>
    }
  `,
})
export class TenantDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly tenantService = inject(TenantService);
  private readonly leaseService = inject(LeaseService);
  private readonly roles = inject(RoleService);
  private readonly title = inject(Title);

  readonly tabs = TABS;
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly tenant = signal<Tenant | null>(null);
  readonly activeTab = signal<TabId>('info');

  readonly leases = signal<Lease[]>([]);
  readonly leasesLoading = signal(false);

  readonly showForm = signal(false);

  readonly canManage = this.roles.canManage;
  canViewTenantContact(): boolean {
    return this.roles.isManagerOrAbove();
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.ngOnInit();
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id')!;
    this.tenantService.getTenant(id).subscribe({
      next: (t) => {
        this.tenant.set(t);
        this.title.setTitle(`${t.first_name} ${t.last_name} – DHH`);
        this.loading.set(false);
        this.loadLeases(id);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  private loadLeases(tenantId: string): void {
    this.leasesLoading.set(true);
    this.leaseService.getLeasesForTenant(tenantId).subscribe({
      next: (leases) => {
        this.leases.set(leases);
        this.leasesLoading.set(false);
      },
      error: (err) => {
        this.leasesLoading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  onTenantSaved(updated: Tenant): void {
    this.tenant.set(updated);
    this.title.setTitle(`${updated.first_name} ${updated.last_name} – DHH`);
    this.showForm.set(false);
  }
}
