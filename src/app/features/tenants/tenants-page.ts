import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { Tenant, TenantService } from '../../core/services/tenant.service';
import { RoleService } from '../../core/role/role.service';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';

@Component({
  selector: 'app-tenants-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    PageHeaderComponent,
    LoadErrorComponent,
    RouterLink,
    FormsModule,
    NgIconComponent,
  ],
  styles: `
    .page-header {
      padding: 1.25rem 1.5rem 0;
      margin-bottom: 0;
    }

    .toolbar {
      display: flex;
      gap: 0.75rem;
      padding: 1rem 1.5rem 0;
      flex-wrap: wrap;
    }

    /* Input look comes from the global .dhh-input class. */
    .search-input {
      flex: 1;
      min-width: 200px;
      font-size: 0.9375rem;
    }

    .tenant-list {
      padding: 1rem 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .tenant-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.5rem;
      padding: 0.875rem 1rem;
      text-decoration: none;
      color: inherit;
      transition:
        border-color 0.15s,
        box-shadow 0.15s;

      &:hover {
        border-color: var(--brand-border);
        box-shadow: 0 1px 4px rgb(0 0 0 / 0.06);
      }
    }

    .tenant-name {
      font-weight: 600;
      color: var(--slate-800);
      margin: 0;
      font-size: 1rem;
    }
    .tenant-email {
      font-size: 0.875rem;
      color: var(--slate-500);
      margin: 0;
    }

    .loading {
      padding: 2rem 1.5rem;
      color: var(--slate-500);
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="tenants" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <app-page-header class="page-header" title="Tenants" />

    <div class="toolbar">
      <input
        class="search-input dhh-input"
        type="search"
        placeholder="Search by name or email…"
        [(ngModel)]="searchQuery"
        aria-label="Search tenants"
      />
    </div>

    @if (loading()) {
      <p class="loading">Loading tenants…</p>
    } @else if (filtered().length === 0) {
      <app-empty-state
        [message]="searchQuery() ? 'No tenants match your search.' : 'No tenants yet.'"
      />
    } @else {
      <div class="tenant-list">
        @for (tenant of filtered(); track tenant.id) {
          <a class="tenant-row" [routerLink]="['/tenants', tenant.id]">
            <div>
              <p class="tenant-name">{{ tenant.last_name }}, {{ tenant.first_name }}</p>
              @if (canViewTenantContact() && tenant.email) {
                <p class="tenant-email">{{ tenant.email }}</p>
              }
            </div>
            <ng-icon name="heroChevronRight" size="18" style="color:var(--slate-600)" />
          </a>
        }
      </div>
    }
  `,
})
export class TenantsPage implements OnInit {
  private readonly tenantService = inject(TenantService);
  private readonly roles = inject(RoleService);
  private readonly title = inject(Title);

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly tenants = signal<Tenant[]>([]);
  readonly searchQuery = signal('');

  readonly filtered = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.tenants();
    return this.tenants().filter(
      (t) =>
        t.first_name.toLowerCase().includes(q) ||
        t.last_name.toLowerCase().includes(q) ||
        (t.email ?? '').toLowerCase().includes(q),
    );
  });

  canViewTenantContact(): boolean {
    return this.roles.isManagerOrAbove();
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.ngOnInit();
  }

  ngOnInit(): void {
    this.title.setTitle('Tenants – DHH');
    this.tenantService.getTenants().subscribe({
      next: (tenants) => {
        this.tenants.set(tenants);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }
}
