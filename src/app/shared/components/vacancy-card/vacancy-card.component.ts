import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgIconComponent } from '@ng-icons/core';
import { CardComponent } from '../../ui/card.component';
import { friendlyDate, money, moneyWhole } from '../../format';
import { VacancyInfo } from '../../vacancy';

/**
 * What an empty house is costing: days vacant, estimated lost rent, and
 * the actual charges piling up, each labelled with its source.
 */
@Component({
  selector: 'app-vacancy-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardComponent, NgIconComponent],
  styles: `
    :host {
      display: block;
    }
    .vacancy {
      border-left: 6px solid var(--amber-bright);
    }
    .head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .kicker {
      margin: 0;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--muted);
      display: flex;
      align-items: center;
      gap: 0.375rem;
    }
    .headline {
      margin: 0.125rem 0 0;
      font-size: 1.5rem;
      font-weight: 760;
      color: var(--ink);
    }
    .since {
      margin: 0;
      color: var(--muted);
      font-size: 0.9375rem;
    }
    .rows {
      margin-top: 0.875rem;
      display: grid;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.4375rem 0;
      border-bottom: 1px solid var(--line);
      font-size: 0.9375rem;
    }
    .row:last-child {
      border-bottom: 0;
    }
    .row .label {
      color: var(--muted);
    }
    .row .value {
      font-weight: 600;
      white-space: nowrap;
    }
    .note {
      margin: 0.75rem 0 0;
      font-size: 0.8125rem;
      color: var(--muted);
    }
  `,
  template: `
    <app-card class="vacancy">
      <div class="head">
        <div>
          <p class="kicker">
            <ng-icon name="heroExclamationTriangle" size="15" />
            Vacant house
          </p>
          @if (vacancy().days !== null) {
            <p class="headline">
              {{ vacancy().days }} {{ vacancy().days === 1 ? 'day' : 'days' }} vacant · ~{{
                totalLabel()
              }}
              lost so far
            </p>
          } @else {
            <p class="headline">Vacant — start date unknown</p>
          }
        </div>
        @if (vacancy().start) {
          <p class="since">Empty since {{ friendlyDate(vacancy().start!) }}</p>
        }
      </div>

      @if (vacancy().days !== null) {
        <div class="rows">
          <div class="row">
            <span class="label">
              Estimated lost rent
              @if (vacancy().basisRent) {
                (at {{ moneyWhole(vacancy().basisRent) }}/mo, the last lease rent)
              }
            </span>
            <span class="value">
              {{ vacancy().lostRent === null ? 'unknown' : '~' + money(vacancy().lostRent) }}
            </span>
          </div>
          @if (canManage()) {
            <div class="row">
              <span class="label">
                Momentum statement charges
                @if (vacancy().statementMonths > 0) {
                  ({{ vacancy().statementMonths }}
                  {{
                    vacancy().statementMonths === 1 ? 'full vacant month' : 'full vacant months'
                  }})
                }
              </span>
              <span class="value">{{ money(vacancy().statementCosts) }}</span>
            </div>
            <div class="row">
              <span class="label">Turn / re-lease costs we paid (repairs, cleaning, legal)</span>
              <span class="value">{{ money(vacancy().turnCosts) }}</span>
            </div>
            <div class="row">
              <span class="label">Other costs we paid while vacant (utilities, travel, …)</span>
              <span class="value">{{ money(vacancy().otherOwnerCosts) }}</span>
            </div>
          }
        </div>
        <p class="note">
          Lost rent is an estimate, prorated daily from the last lease.
          @if (canManage()) {
            Statement charges are Momentum's deductions; costs we paid are our own receipts, so the
            two don't overlap. The partial first month's statement is left out.
          } @else {
            Costs on top of lost rent aren't shown for view-only accounts.
          }
          @if (vacancy().nextLeaseStart) {
            Next lease starts {{ friendlyDate(vacancy().nextLeaseStart!) }}.
          }
        </p>
      } @else {
        <p class="note">
          No earlier lease on file dates this vacancy, so there's no cost estimate yet.
          @if (vacancy().nextLeaseStart) {
            Next lease starts {{ friendlyDate(vacancy().nextLeaseStart!) }}.
          }
        </p>
      }
    </app-card>
  `,
})
export class VacancyCardComponent {
  readonly vacancy = input.required<VacancyInfo>();
  readonly canManage = input(false);

  readonly totalLabel = computed(() => moneyWhole(this.vacancy().total ?? 0));

  protected readonly friendlyDate = friendlyDate;
  protected readonly money = money;
  protected readonly moneyWhole = moneyWhole;
}
