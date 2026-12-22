import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NgIconComponent } from '@ng-icons/core';
import { PropertySummary } from '../../../core/services/property.service';
import { BadgeComponent } from '../../../shared/ui/badge.component';

@Component({
  selector: 'app-property-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BadgeComponent, RouterLink, NgIconComponent, DecimalPipe, CurrencyPipe],
  styles: `
    .card {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      text-decoration: none;
      color: inherit;
      transition:
        box-shadow 0.15s,
        transform 0.15s;

      &:hover {
        box-shadow: 0 4px 12px rgb(0 0 0 / 0.08);
        transform: translateY(-1px);
      }
    }

    .photo {
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      background: linear-gradient(135deg, var(--brand-300), var(--sand-300));
      display: block;
    }

    .photo-placeholder {
      width: 100%;
      aspect-ratio: 16 / 9;
      background: linear-gradient(135deg, var(--brand-300), var(--sand-300));
      display: flex;
      align-items: center;
      justify-content: center;
      color: rgba(255, 255, 255, 0.85);
    }

    .body {
      padding: 1rem;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }

    .address {
      font-weight: 600;
      font-size: 1rem;
      color: var(--ink);
      margin: 0;
    }

    .city-state {
      font-size: 0.875rem;
      color: var(--muted);
      margin: 0;
    }

    .badge-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      margin-top: 0.25rem;
    }

    .specs {
      font-size: 0.8125rem;
      color: var(--muted);
      margin: 0;
    }

    .market-value {
      font-size: 0.8125rem;
      color: var(--muted);
      font-weight: 600;
      margin: 0;
    }

    .monthly-rent {
      font-size: 0.8125rem;
      color: var(--ink);
      font-weight: 600;
      margin: 0;
    }
  `,
  template: `
    <a class="card" [routerLink]="['/properties', property().id]">
      @if (signedPhotoUrl()) {
        <img class="photo" [src]="signedPhotoUrl()!" [alt]="property().address_line1" />
      } @else {
        <div class="photo-placeholder">
          <ng-icon name="heroBuildingOffice2" size="40" />
        </div>
      }

      <div class="body">
        <p class="address">{{ property().address_line1 }}</p>
        <p class="city-state">{{ property().city }}, {{ property().state }} {{ property().zip }}</p>

        <div class="badge-row">
          @if (!property().is_active) {
            <app-badge variant="neutral">Past house · sold/inactive</app-badge>
          } @else if (property().isOccupied) {
            <app-badge variant="rented">Rented</app-badge>
          } @else if (vacancyDays() !== null) {
            <app-badge variant="vacant">
              Vacant · {{ vacancyDays() }} {{ vacancyDays() === 1 ? 'day' : 'days' }}
            </app-badge>
          } @else {
            <app-badge variant="vacant">Vacant</app-badge>
          }
        </div>

        @if (property().bedrooms || property().bathrooms || property().square_footage) {
          <p class="specs">
            @if (property().bedrooms) {
              {{ property().bedrooms }} bd
            }
            @if (property().bathrooms) {
              · {{ property().bathrooms }} ba
            }
            @if (property().square_footage) {
              · {{ property().square_footage | number }} sq ft
            }
          </p>
        }

        @if (property().latestMarketValue) {
          <p class="market-value">
            Worth about
            {{ property().latestMarketValue!.market_value | currency: 'USD' : 'symbol' : '1.0-0' }}
          </p>
        }

        @if (!property().is_active) {
          <p class="monthly-rent">No longer owned — history kept</p>
        } @else if (!property().isOccupied) {
          <p class="monthly-rent">No rent coming in</p>
        } @else if (property().monthlyRent) {
          <p class="monthly-rent">
            {{ property().monthlyRent | currency: 'USD' : 'symbol' : '1.0-0' }}/mo
          </p>
        }
      </div>
    </a>
  `,
})
export class PropertyCardComponent {
  readonly property = input.required<PropertySummary>();
  readonly signedPhotoUrl = input<string | null>(null);
  /** Inclusive days vacant, when the vacancy start is known. */
  readonly vacancyDays = input<number | null>(null);
}
