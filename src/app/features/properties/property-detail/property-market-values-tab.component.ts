import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { NgIconComponent } from '@ng-icons/core';
import { PropertyMarketValue } from '../../../core/services/property-market-value.service';
import { PROPERTY_TAB_STYLES } from './tab-styles';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { CardComponent } from '../../../shared/ui/card.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';

/** Market-values tab for one house. */
@Component({
  selector: 'app-property-market-values-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    CurrencyPipe,
    DatePipe,
    NgIconComponent,
  ],
  styles: [PROPERTY_TAB_STYLES],
  template: `
    @if (canManage()) {
      <div class="action-bar">
        <button app-button variant="primary" (click)="add.emit()">
          <ng-icon name="heroPlus" size="16" />
          Add value
        </button>
      </div>
    }
    @if (loading()) {
      <p class="loading">Loading market values…</p>
    } @else if (values().length === 0) {
      <app-empty-state message="No market values on record." />
    } @else {
      @for (mv of values(); track mv.id) {
        <app-card
          padding="sm"
          class="lease-card"
          style="display:flex;align-items:center;justify-content:space-between;gap:1rem;"
        >
          <div>
            <p style="margin:0;font-size:1rem;font-weight:600;color:var(--slate-800)">
              {{ mv.market_value | currency: 'USD' : 'symbol' : '1.0-0' }}
            </p>
            <p style="margin:0;font-size:0.875rem;color:var(--slate-500)">
              {{ marketValueSourceLabel(mv.source) }} ·
              {{ mv.value_date | date: 'mediumDate' }}
            </p>
            @if (mv.notes) {
              <p style="margin:0.25rem 0 0;font-size:0.8125rem;color:var(--slate-600)">
                {{ mv.notes }}
              </p>
            }
          </div>
          @if (canManage()) {
            <button
              app-button
              variant="ghost"
              size="sm"
              title="Edit"
              style="flex-shrink:0"
              (click)="edit.emit(mv)"
            >
              <ng-icon name="heroPencilSquare" size="14" />
              Edit
            </button>
          }
        </app-card>
      }
    }
  `,
})
export class PropertyMarketValuesTabComponent {
  readonly values = input<PropertyMarketValue[]>([]);
  readonly loading = input(false);
  readonly canManage = input(false);
  readonly add = output<void>();
  readonly edit = output<PropertyMarketValue>();

  marketValueSourceLabel(source: PropertyMarketValue['source']): string {
    switch (source) {
      case 'zillow':
        return 'Zillow estimate';
      case 'appraisal':
        return 'Appraisal';
      case 'county_assessor':
        return 'County assessor';
      case 'manual':
        return 'Manual entry';
      default:
        return 'Other source';
    }
  }
}
