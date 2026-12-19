import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { PropertyService, PropertyWithOccupancy } from '../../core/services/property.service';
import { ExpenseService, ExpenseWithCategory } from '../../core/services/expense.service';
import { ApprovalService, ApprovalRequirement } from '../../core/services/approval.service';
import { RoleService } from '../../core/role/role.service';
import { Lease, LeaseService } from '../../core/services/lease.service';
import {
  GuaranteedPaymentService,
  GuaranteedPayment,
} from '../../core/services/guaranteed-payment.service';

interface AttentionItem {
  kind: 'expiring' | 'mismatch' | 'vacant' | 'approvals';
  kicker: string;
  title: string;
  body: string;
  link: string[];
  linkLabel: string;
  tone: 'red' | 'amber' | 'green';
}

interface ActivityItem {
  icon: string;
  title: string;
  body: string;
  date: string;
  link: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgIconComponent, CurrencyPipe, DatePipe, FormsModule],
  styles: `
    .top {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      align-items: flex-start;
      flex-wrap: wrap;
      margin-bottom: 1.25rem;
    }
    .ask {
      display: flex;
      gap: 0.5rem;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 999px;
      padding: 0.5rem 0.5rem 0.5rem 1.125rem;
      box-shadow: var(--shadow);
      flex: 1 1 22rem;
      max-width: 30rem;
    }
    .ask input {
      border: 0;
      outline: 0;
      background: transparent;
      flex: 1;
      min-width: 0;
      font-size: 1rem;
      color: var(--ink);
    }
    .answer {
      margin-bottom: 1rem;
    }
    .answer p {
      margin: 0;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 1rem;
    }
    @media (max-width: 900px) {
      .grid {
        grid-template-columns: 1fr;
      }
      .ask {
        max-width: none;
      }
    }
    .attention {
      border-left: 6px solid var(--amber-bright);
    }
    .attention.red {
      border-left-color: #cf6a5e;
    }
    .attention.green {
      border-left-color: #5b9a76;
    }
    .big {
      font-size: 1.5rem;
      font-weight: 760;
      margin: 0.125rem 0 0.375rem;
    }
    .muted {
      color: var(--muted);
      margin: 0;
    }
    .actions {
      margin-top: 0.875rem;
    }
    h2.section {
      font-family: inherit;
      font-size: 1.3125rem;
      margin: 1.625rem 0 0.75rem;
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
      text-decoration: none;
      color: inherit;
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
    .source {
      font-size: 0.8125rem;
      color: var(--muted);
    }
    .loading {
      color: var(--muted);
    }
  `,
  template: `
    <div class="dhh-page">
      <header class="top">
        <div>
          <h1 class="dhh-page-title">{{ greeting() }}</h1>
          <p class="dhh-page-sub">
            Here's what needs attention across our {{ properties().length || '' }} houses.
          </p>
        </div>
        <form class="ask" (ngSubmit)="ask()">
          <input
            name="question"
            [(ngModel)]="question"
            placeholder="Ask anything… “Which house is vacant?”"
            aria-label="Ask a question about our houses"
          />
          <button class="dhh-btn dhh-btn--primary" type="submit">
            <ng-icon name="heroMagnifyingGlass" size="16" />
            Ask
          </button>
        </form>
      </header>

      @if (answer()) {
        <div class="dhh-card answer">
          <p class="dhh-kicker">Answer</p>
          <p>{{ answer() }}</p>
        </div>
      }

      @if (loading()) {
        <p class="loading">Loading our houses…</p>
      } @else {
        @if (attention().length > 0) {
          <div class="grid">
            @for (item of attention(); track item.title + item.kind) {
              <div class="dhh-card attention" [class.red]="item.tone === 'red'" [class.green]="item.tone === 'green'">
                <p class="dhh-kicker">{{ item.kicker }}</p>
                <p class="big">{{ item.title }}</p>
                <p class="muted">{{ item.body }}</p>
                <div class="actions">
                  <a class="dhh-btn dhh-btn--primary" [routerLink]="item.link">
                    {{ item.linkLabel }}
                  </a>
                </div>
              </div>
            }
          </div>
        } @else {
          <div class="dhh-card attention green">
            <p class="dhh-kicker">All quiet</p>
            <p class="big">Nothing needs attention</p>
            <p class="muted">No leases ending soon, no vacant houses, nothing waiting on you.</p>
          </div>
        }

        <h2 class="section">Our houses at a glance</h2>
        <div class="grid">
          <a class="dhh-card" routerLink="/properties" style="text-decoration:none;color:inherit">
            <p class="dhh-kicker">Houses</p>
            <p class="big">{{ properties().length }}</p>
            <p class="muted">{{ rentedCount() }} rented · {{ vacantCount() }} vacant</p>
          </a>
          <div class="dhh-card">
            <p class="dhh-kicker">Rent coming in</p>
            <p class="big">{{ totalMonthlyRent() | currency: 'USD' : 'symbol' : '1.0-0' }}</p>
            <p class="muted">per month, when everyone's paying</p>
          </div>
          <div class="dhh-card">
            <p class="dhh-kicker">Worth about</p>
            <p class="big">{{ totalMarketValue() | currency: 'USD' : 'symbol' : '1.0-0' }}</p>
            <p class="muted">combined estimated value</p>
          </div>
        </div>

        @if (activity().length > 0) {
          <h2 class="section">Lately</h2>
          <div class="dhh-card">
            <div class="timeline">
              @for (event of activity(); track event.title + event.date) {
                <a class="event" [routerLink]="event.link">
                  <span class="dot"><ng-icon [name]="event.icon" size="17" /></span>
                  <span>
                    <p><strong>{{ event.title }}</strong></p>
                    <p>{{ event.body }}</p>
                    <p class="source">{{ event.date | date: 'mediumDate' }}</p>
                  </span>
                </a>
              }
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class DashboardPage implements OnInit {
  private readonly propertyService = inject(PropertyService);
  private readonly leaseService = inject(LeaseService);
  private readonly approvalService = inject(ApprovalService);
  private readonly expenseService = inject(ExpenseService);
  private readonly gpService = inject(GuaranteedPaymentService);
  private readonly roles = inject(RoleService);
  private readonly title = inject(Title);

  readonly loading = signal(true);
  readonly properties = signal<PropertyWithOccupancy[]>([]);
  readonly leases = signal<Lease[]>([]);
  readonly recentExpenses = signal<ExpenseWithCategory[]>([]);
  readonly recentGPs = signal<GuaranteedPayment[]>([]);
  readonly answer = signal<string | null>(null);
  question = '';

  /** One fetch for both expense and guaranteed-payment approvals. */
  readonly pendingApprovals = toSignal(
    this.approvalService.getPendingForMe().pipe(catchError(() => of([] as ApprovalRequirement[]))),
    { initialValue: [] as ApprovalRequirement[] },
  );

  readonly rentedCount = computed(() => this.properties().filter((p) => p.isOccupied).length);
  readonly vacantCount = computed(() => this.properties().length - this.rentedCount());
  readonly totalMonthlyRent = computed(() =>
    this.leases()
      .filter((l) => l.status === 'active')
      .reduce((sum, l) => sum + Number(l.monthly_rent), 0),
  );
  readonly totalMarketValue = computed(() =>
    this.properties().reduce((sum, p) => sum + (p.latestMarketValue?.market_value ?? 0), 0),
  );

  readonly attention = computed<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    const now = Date.now();
    const byId = new Map(this.properties().map((p) => [p.id, p]));

    for (const lease of this.leases()) {
      const property = byId.get(lease.property_id);
      if (!property || !lease.end_date) continue;
      const end = new Date(lease.end_date + 'T00:00:00').getTime();
      const days = Math.ceil((end - now) / DAY_MS);

      if (lease.status === 'active' && days < 0) {
        items.push({
          kind: 'mismatch',
          kicker: 'Something doesn’t add up',
          title: property.address_line1,
          body: `The lease ended ${this.friendlyDate(lease.end_date)}, but the house still shows as rented. One of those is wrong.`,
          link: ['/properties', property.id],
          linkLabel: 'Look at this house',
          tone: 'red',
        });
      } else if (lease.status === 'active' && days <= 60) {
        items.push({
          kind: 'expiring',
          kicker: 'Lease ending soon',
          title: property.address_line1,
          body: `The lease ends ${this.friendlyDate(lease.end_date)} (${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}). Time to talk renewal or turnover.`,
          link: ['/properties', property.id],
          linkLabel: 'Look at this house',
          tone: 'amber',
        });
      } else if (lease.status !== 'active' && !property.isOccupied && days >= 0) {
        items.push({
          kind: 'mismatch',
          kicker: 'Something doesn’t add up',
          title: property.address_line1,
          body: `The house is marked vacant, but a lease on file runs until ${this.friendlyDate(lease.end_date)}. One of those is wrong.`,
          link: ['/properties', property.id],
          linkLabel: 'Look at this house',
          tone: 'red',
        });
      }
    }

    const vacant = this.properties().filter((p) => !p.isOccupied);
    const mismatchIds = new Set(
      items.filter((i) => i.kind === 'mismatch').map((i) => i.title),
    );
    for (const property of vacant) {
      if (mismatchIds.has(property.address_line1)) continue;
      items.push({
        kind: 'vacant',
        kicker: 'Vacant house',
        title: property.address_line1,
        body: 'No rent coming in on this one right now.',
        link: ['/properties', property.id],
        linkLabel: 'Look at this house',
        tone: 'amber',
      });
    }

    if (this.canManage() && this.pendingApprovals().length > 0) {
      const count = this.pendingApprovals().length;
      items.push({
        kind: 'approvals',
        kicker: 'Waiting for your approval',
        title: `${count} item${count === 1 ? '' : 's'}`,
        body: 'Expenses or hours the family needs you to approve or reject.',
        link: ['/expenses'],
        linkLabel: 'Review in Money',
        tone: 'amber',
      });
    }

    return items;
  });

  readonly activity = computed<ActivityItem[]>(() => {
    if (!this.canManage()) return [];
    const events: ActivityItem[] = [
      ...this.recentExpenses().map((exp) => ({
        icon: 'heroBanknotes',
        title: `Expense: ${exp.description}`,
        body: `$${Number(exp.amount).toFixed(2)}${exp.properties?.address_line1 ? ` · ${exp.properties.address_line1}` : ' · LLC-wide'} · ${exp.status}`,
        date: exp.date,
        link: ['/expenses', exp.id],
      })),
      ...this.recentGPs().map((gp) => ({
        icon: 'heroClock',
        title: `Hours logged: ${gp.work_description}`,
        body: `${gp.hours_billed} hrs · ${gp.status}`,
        date: gp.work_date,
        link: ['/guaranteed-payments', gp.id],
      })),
    ];
    return events.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  });

  canManage(): boolean {
    return this.roles.isManagerOrAbove();
  }

  greeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }

  ngOnInit(): void {
    this.title.setTitle('Home – DHH');
    this.propertyService.getProperties().subscribe({
      next: (properties) => {
        this.properties.set(properties);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.leaseService.getAllLeases().subscribe({
      next: (leases) => this.leases.set(leases),
      error: () => {},
    });

    if (this.canManage()) {
      this.expenseService.getRecentExpenses(5).subscribe({
        next: (expenses) => this.recentExpenses.set(expenses),
        error: () => {},
      });
      this.gpService.getRecentPayments(5).subscribe({
        next: (gps) => this.recentGPs.set(gps),
        error: () => {},
      });
    }
  }

  /**
   * Simple client-side answers over already-loaded houses and leases.
   * Anything it cannot answer gets an honest fallback; the AI-backed
   * Ask arrives with the capture pipeline.
   */
  ask(): void {
    const q = this.question.trim().toLowerCase();
    if (!q) return;
    const money = (n: number) => '$' + Math.round(n).toLocaleString();

    const streetMatches = this.properties().filter((p) => {
      const street = p.address_line1.toLowerCase().replace(/^\d+\s+/, '');
      return street.length > 5 && q.includes(street);
    });
    const named =
      this.properties().find((p) => q.includes(p.address_line1.toLowerCase())) ??
      (streetMatches.length === 1 ? streetMatches[0] : undefined);

    if (!named && streetMatches.length > 1) {
      this.answer.set(
        `We have ${streetMatches.length} houses there: ` +
          streetMatches
            .map(
              (p) =>
                `${p.address_line1} (${p.isOccupied ? 'rented' : 'vacant'}${p.monthlyRent ? `, ${money(p.monthlyRent)}/month` : ''})`,
            )
            .join('; ') +
          '. Name the house number and I can tell you more.',
      );
      return;
    }

    if (named) {
      const lease =
        this.leases().find((l) => l.property_id === named.id && l.status === 'active') ??
        this.leases().find((l) => l.property_id === named.id);
      const parts = [
        `${named.address_line1} is ${named.isOccupied ? 'rented' : 'vacant'}`,
        named.monthlyRent ? `for ${money(named.monthlyRent)}/month` : null,
        lease?.end_date ? `and the lease on file ends ${this.friendlyDate(lease.end_date)}` : null,
      ].filter(Boolean);
      this.answer.set(parts.join(' ') + '. Open the house under Houses for its full story.');
      return;
    }

    if (q.includes('vacant') || q.includes('empty')) {
      const vacant = this.properties().filter((p) => !p.isOccupied);
      this.answer.set(
        vacant.length === 0
          ? 'No houses are vacant right now — everything is rented.'
          : `Vacant right now: ${vacant.map((p) => p.address_line1).join(', ')}.`,
      );
      return;
    }

    if (q.includes('rent') && (q.includes('total') || q.includes('much') || q.includes('coming'))) {
      this.answer.set(
        `Rent across the ${this.rentedCount()} rented houses is ${money(this.totalMonthlyRent())} per month.`,
      );
      return;
    }

    if (q.includes('how many') && (q.includes('house') || q.includes('propert'))) {
      this.answer.set(
        `We have ${this.properties().length} houses: ${this.rentedCount()} rented and ${this.vacantCount()} vacant.`,
      );
      return;
    }

    if (q.includes('lease') && (q.includes('end') || q.includes('expir'))) {
      const upcoming = this.leases()
        .filter((l) => l.status === 'active' && l.end_date)
        .sort((a, b) => a.end_date!.localeCompare(b.end_date!))[0];
      const property = upcoming
        ? this.properties().find((p) => p.id === upcoming.property_id)
        : undefined;
      this.answer.set(
        upcoming && property
          ? `The next lease to end is ${property.address_line1}, on ${this.friendlyDate(upcoming.end_date!)}.`
          : 'No active leases with an end date are on file.',
      );
      return;
    }

    this.answer.set(
      'I can answer simple questions about our houses right now — try “Which house is vacant?”, “How much rent is coming in?”, or name a street, like “When does the Mark Alan lease end?”. Searching every email and text arrives with automatic filing.',
    );
  }

  private friendlyDate(iso: string): string {
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
}
