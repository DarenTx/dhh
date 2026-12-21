import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { Tenant, TenantService } from '../../core/services/tenant.service';
import { LeaseService, LeaseWithProperty } from '../../core/services/lease.service';
import { RoleService } from '../../core/role/role.service';
import { NotesSectionComponent } from '../../shared/components/notes-section/notes-section.component';
import { TenantFormComponent } from '../properties/tenant-form/tenant-form.component';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { BadgeComponent } from '../../shared/ui/badge.component';
import { ButtonComponent } from '../../shared/ui/button.component';
import { friendlyDate, moneyWhole } from '../../shared/format';
import { CardComponent } from '../../shared/ui/card.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';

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
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    PageHeaderComponent,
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
    }

    .header {
      padding: 0.75rem 1.5rem 0;
      margin-bottom: 0;
    }

    .tab-bar {
      display: flex;
      gap: 0.5rem;
      border-bottom: 1px solid var(--slate-200);
      padding: 0 1.5rem 0.75rem;
      margin-top: 1rem;
      overflow-x: auto;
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
      margin-bottom: 0.75rem;
    }

    .lease-card h3 {
      margin: 0 0 0.5rem;
      font-size: 1rem;
      font-weight: 600;
      color: var(--slate-800);
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .lease-meta {
      font-size: 0.875rem;
      color: var(--slate-500);
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.5rem;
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
      <a app-button variant="link" size="sm" routerLink="/tenants">Tenants</a>
      <span>/</span>
      <span>{{ tenant() ? tenant()!.first_name + ' ' + tenant()!.last_name : 'Loading…' }}</span>
    </nav>

    @if (loading()) {
      <p style="padding: 2rem 1.5rem; color: var(--slate-500);">Loading…</p>
    } @else if (!tenant()) {
      <p style="padding: 2rem 1.5rem; color: var(--danger);">Tenant not found.</p>
    } @else {
      <app-page-header class="header" [title]="tenant()!.first_name + ' ' + tenant()!.last_name">
        @if (canManage()) {
          <button app-button variant="primary" (click)="showForm.set(true)">
            <ng-icon name="heroPencilSquare" size="16" />
            Edit
          </button>
        }
      </app-page-header>

      <div class="tab-bar">
        @for (tab of tabs; track tab.id) {
          <button
            app-button
            variant="chip"
            [active]="activeTab() === tab.id"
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
              <app-empty-state message="No lease history." />
            } @else {
              @for (lease of leases(); track lease.id) {
                <app-card padding="sm" class="lease-card">
                  <h3>
                    <a app-button variant="link" [routerLink]="['/properties', lease.property_id]">
                      {{ lease.property?.address_line1 ?? 'House' }}
                    </a>
                    <app-badge [variant]="lease.status === 'active' ? 'success' : 'neutral'">
                      {{ lease.status }}
                    </app-badge>
                  </h3>
                  <div class="lease-meta">
                    <span>
                      {{ friendlyDate(lease.start_date) }}
                      @if (lease.end_date) {
                        – {{ friendlyDate(lease.end_date) }}
                      }
                    </span>
                    @if (lease.monthly_rent) {
                      <span>{{ moneyWhole(lease.monthly_rent) }}/mo</span>
                    }
                  </div>
                </app-card>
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

  readonly leases = signal<LeaseWithProperty[]>([]);
  readonly leasesLoading = signal(false);

  readonly showForm = signal(false);

  readonly friendlyDate = friendlyDate;
  readonly moneyWhole = moneyWhole;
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
