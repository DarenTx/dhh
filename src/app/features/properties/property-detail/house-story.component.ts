import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { NgIconComponent } from '@ng-icons/core';
import { Lease } from '../../../core/services/lease.service';
import { MonthlyStatement } from '../../../core/services/monthly-statement.service';
import { PropertySummary } from '../../../core/services/property.service';
import { Tenant } from '../../../core/services/tenant.service';
import { CardComponent } from '../../../shared/ui/card.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';

export interface TimelineEvent {
  icon: string;
  title: string;
  body: string;
  date: string;
  source: string;
}

/** Plain-language house story: facts, payment history, timeline. */
@Component({
  selector: 'app-house-story',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardComponent, EmptyStateComponent, CurrencyPipe, DatePipe, NgIconComponent],
  styles: `
    .story {
      padding: 1rem 1.5rem 0;
      display: grid;
      grid-template-columns: 1fr;
      gap: 1rem;
    }
    .story-facts {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 0.75rem;
    }
    @media (max-width: 900px) {
      .story-facts {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    .fact {
      background: var(--sand-100);
      border-radius: 14px;
      padding: 0.8125rem;
    }
    .fact .label {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: var(--muted);
      font-weight: 700;
    }
    .fact .value {
      font-size: 1.125rem;
      font-weight: 740;
      margin-top: 0.1875rem;
      color: var(--ink);
    }
    .story h2 {
      font-family: inherit;
      font-size: 1.3125rem;
      margin: 0.5rem 0 0;
    }
    .statement-rows {
      display: flex;
      flex-direction: column;
    }
    .statement-row {
      display: grid;
      grid-template-columns: 6.5rem 1fr auto;
      gap: 0.75rem;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--line, var(--sand-200));
      align-items: baseline;
    }
    .statement-row:last-child {
      border-bottom: none;
    }
    .statement-month {
      font-weight: 600;
    }
    .negative {
      color: var(--danger-strong);
    }
    .timeline {
      display: grid;
    }
    .event {
      display: grid;
      grid-template-columns: 2.125rem 1fr;
      gap: 0.75rem;
      padding: 0.875rem 0;
      border-bottom: 1px solid var(--line);
    }
    .event:last-child {
      border-bottom: 0;
    }
    .dot {
      width: 2.125rem;
      height: 2.125rem;
      border-radius: 50%;
      background: var(--brand-soft);
      color: var(--brand-700);
      display: grid;
      place-items: center;
    }
    .event p {
      margin: 0.125rem 0;
    }
    .event .source {
      font-size: 0.8125rem;
      color: var(--muted);
    }
  `,
  template: `
    <section class="story">
      <app-card>
        <div class="story-facts">
          <div class="fact">
            <div class="label">Rent</div>
            <div class="value">
              @if (property().monthlyRent) {
                {{ property().monthlyRent | currency: 'USD' : 'symbol' : '1.0-0' }}/mo
              } @else {
                —
              }
            </div>
          </div>
          <div class="fact">
            <div class="label">Lease ends</div>
            <div class="value">
              @if (activeLease()?.end_date) {
                {{ activeLease()!.end_date | date: 'mediumDate' }}
              } @else {
                —
              }
            </div>
          </div>
          <div class="fact">
            <div class="label">Renters</div>
            <div class="value" style="font-size:1rem">
              @if (activeLeaseTenants().length > 0) {
                @for (t of activeLeaseTenants(); track t.id) {
                  <span>{{ t.first_name }} {{ t.last_name }}</span>
                  @if (!$last) {
                    <span>, </span>
                  }
                }
              } @else {
                —
              }
            </div>
          </div>
          <div class="fact">
            <div class="label">Worth about</div>
            <div class="value">
              @if (property().latestMarketValue) {
                {{
                  property().latestMarketValue!.market_value | currency: 'USD' : 'symbol' : '1.0-0'
                }}
              } @else {
                —
              }
            </div>
          </div>
        </div>
        <p style="color:var(--muted);margin:0.875rem 0 0">
          These details come from the leases and records below. As automatic filing from email and
          group texts comes online, they'll fill themselves in — each item showing where it came
          from.
        </p>
      </app-card>

      @if (canManage() && statements().length > 0) {
        <h2>Payment history</h2>
        <app-card>
          <p style="color:var(--muted);margin:0 0 0.75rem">
            From Momentum Real Estate monthly statements.
            {{ statementsYearLabel() }} disbursements total
            <strong>{{ statementsDisbursementTotal() | currency: 'USD' }}</strong>.
          </p>
          <div class="statement-rows">
            @for (st of statements(); track st.id) {
              <div class="statement-row">
                <span class="statement-month">{{ st.period_start | date: 'MMM yyyy' }}</span>
                <span>
                  @if (st.total_income > 0) {
                    {{ st.total_income | currency: 'USD' }} in
                  } @else {
                    <strong>No income</strong>
                  }
                  · {{ st.total_expenses | currency: 'USD' }} expenses
                </span>
                <strong [class.negative]="st.disbursement < 0">
                  {{ st.disbursement | currency: 'USD' }}
                </strong>
              </div>
            }
          </div>
        </app-card>
      }

      <h2>What's happened here</h2>
      <app-card>
        @if (timeline().length === 0) {
          <app-empty-state
            message="Nothing on record yet. Leases, notes, documents, expenses, and inspections for this house will appear here as a story."
          />
        } @else {
          <div class="timeline">
            @for (event of timeline(); track event.title + event.date + event.source) {
              <div class="event">
                <span class="dot"><ng-icon [name]="event.icon" size="17" /></span>
                <span>
                  <p>
                    <strong>{{ event.title }}</strong>
                  </p>
                  <p>{{ event.body }}</p>
                  <p class="source">{{ event.date | date: 'mediumDate' }} · {{ event.source }}</p>
                </span>
              </div>
            }
          </div>
        }
      </app-card>
    </section>
  `,
})
export class HouseStoryComponent {
  readonly property = input.required<PropertySummary>();
  readonly activeLease = input<Lease | null>(null);
  readonly activeLeaseTenants = input<Tenant[]>([]);
  readonly statements = input<MonthlyStatement[]>([]);
  readonly timeline = input<TimelineEvent[]>([]);
  readonly canManage = input(false);

  readonly statementsDisbursementTotal = computed(() =>
    this.statements().reduce((sum, st) => sum + Number(st.disbursement), 0),
  );
  readonly statementsYearLabel = computed(() => {
    const years = [...new Set(this.statements().map((st) => st.period_start.slice(0, 4)))];
    return years.length === 1 ? `${years[0]} ` : '';
  });
}
