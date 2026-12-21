import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { NgIconComponent } from '@ng-icons/core';
import { Lease } from '../../../core/services/lease.service';
import { Tenant } from '../../../core/services/tenant.service';
import { PROPERTY_TAB_STYLES } from './tab-styles';

/** One lease with its tenants (was duplicated in overview + leases tabs). */
@Component({
  selector: 'app-lease-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, TitleCasePipe, NgIconComponent],
  styles: [
    PROPERTY_TAB_STYLES,
    `
      .lease-card {
        margin-bottom: 0.75rem;
      }
      .lease-card.compact {
        flex: 1 1 280px;
        margin-bottom: 0;
      }
      .lease-card h3 {
        margin: 0 0 0.5rem;
        font-size: 1rem;
        font-weight: 600;
        color: var(--slate-800);
      }
      .lease-meta {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: 0.5rem 1.5rem;
        font-size: 0.875rem;
        color: var(--slate-500);
      }
      .doc-link {
        display: inline-flex;
        align-items: center;
        gap: 0.375rem;
        margin-top: 0.75rem;
        font-size: 0.875rem;
        color: var(--blue-700);
        text-decoration: none;
        font-weight: 500;
      }
      .doc-link:hover {
        text-decoration: underline;
      }
      .btn-ghost {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.25rem 0.6rem;
        background: none;
        border: 1px solid var(--slate-200);
        border-radius: 0.375rem;
        font-size: 0.8125rem;
        font-weight: 500;
        color: var(--slate-700);
        cursor: pointer;
      }
      .btn-ghost:hover {
        background: var(--slate-50);
      }
    `,
  ],
  template: `
    <div class="lease-card" [class.compact]="compact()">
      <h3>Lease — {{ lease().status | titlecase }}</h3>
      <div class="lease-meta">
        <span>Start: {{ lease().start_date | date: 'mediumDate' }}</span>
        @if (lease().end_date) {
          <span>End: {{ lease().end_date | date: 'mediumDate' }}</span>
        }
        <span>Rent: {{ lease().monthly_rent | currency }}</span>
        <span>Deposit: {{ lease().security_deposit | currency }}</span>
      </div>

      <div style="margin-top:0.75rem">
        <p
          style="font-size:0.75rem;font-weight:600;color:var(--slate-500);text-transform:uppercase;letter-spacing:0.04em;margin:0 0 0.375rem"
        >
          Tenants
        </p>
        @if (tenantsLoading()) {
          <p style="font-size:0.875rem;color:var(--slate-600);margin:0">Loading…</p>
        } @else if (tenants().length === 0) {
          <p style="font-size:0.875rem;color:var(--slate-600);margin:0">None</p>
        } @else {
          <div style="display:flex;flex-direction:column;gap:0.125rem">
            @for (t of tenants(); track t.id) {
              <span style="font-size:0.9375rem;color:var(--slate-800)"
                >{{ t.first_name }} {{ t.last_name }}</span
              >
            }
          </div>
        }
      </div>

      <div
        style="display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-top:0.75rem"
      >
        @if (documentLink()) {
          <a class="doc-link" [href]="documentLink()" target="_blank" rel="noopener">
            <ng-icon name="heroDocument" size="14" />
            View lease document
          </a>
        } @else {
          <span></span>
        }

        @if (canManage()) {
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            <button
              class="btn-primary"
              style="padding:0.375rem 0.75rem;font-size:0.8125rem"
              (click)="editLease.emit(lease())"
            >
              <ng-icon name="heroPencilSquare" size="14" />
              Edit Lease
            </button>
            <button
              class="btn-ghost"
              style="padding:0.375rem 0.75rem;font-size:0.8125rem"
              (click)="editTenants.emit(lease())"
            >
              <ng-icon name="heroUsers" size="14" />
              Edit Tenants
            </button>
          </div>
        }
      </div>
    </div>
  `,
})
export class LeaseCardComponent {
  readonly lease = input.required<Lease>();
  readonly tenants = input<Tenant[]>([]);
  readonly tenantsLoading = input(false);
  readonly documentLink = input<string | null>(null);
  readonly canManage = input(false);
  readonly compact = input(false);
  readonly editLease = output<Lease>();
  readonly editTenants = output<Lease>();
}
