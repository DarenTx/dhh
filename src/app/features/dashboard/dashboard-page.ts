import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { CardComponent } from '../../shared/ui/card.component';
import { ButtonComponent } from '../../shared/ui/button.component';
import { Router, RouterLink } from '@angular/router';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { PropertyService, PropertySummary } from '../../core/services/property.service';
import { ExpenseService, ExpenseWithCategory } from '../../core/services/expense.service';
import { RoleService } from '../../core/role/role.service';
import { Lease, LeaseService } from '../../core/services/lease.service';
import {
  GuaranteedPaymentService,
  GuaranteedPayment,
} from '../../core/services/guaranteed-payment.service';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import {
  MonthlyStatement,
  MonthlyStatementService,
} from '../../core/services/monthly-statement.service';
import {
  dateTime,
  expenseTitle,
  friendlyDate,
  money,
  moneyWhole,
  todayIso,
} from '../../shared/format';
import { Note, NotesService } from '../../core/services/notes.service';
import { computeVacancy, leaseCoversDate, VacancyInfo } from '../../shared/vacancy';

interface AttentionItem {
  kind: 'expiring' | 'mismatch' | 'vacant';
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
  imports: [
    CardComponent,
    ButtonComponent,
    LoadErrorComponent,
    RouterLink,
    NgIconComponent,
    CurrencyPipe,
    DatePipe,
    FormsModule,
  ],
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
      flex-direction: column;
      gap: 0.5rem;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 1.25rem;
      padding: 0.875rem;
      box-shadow: var(--shadow);
      flex: 1 1 24rem;
      max-width: 34rem;
      min-width: 0;
    }
    /* Input look comes from the global .dhh-input class — the textarea
       must read as editable inside this card, not as static text. */
    .ask textarea {
      resize: none;
      font-size: 1.0625rem;
      min-height: 3.5rem;
      padding: 0.75rem 1rem;
      border-radius: 1rem;
      width: 100%;
    }
    .ask-actions {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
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
      border-left-color: var(--red-light);
    }
    .attention.green {
      border-left-color: var(--brand-500);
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
    .section-sub {
      color: var(--muted);
      margin: -0.5rem 0 0.75rem;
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
    @if (loadError()) {
      <app-load-error what="your home page" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="dhh-page">
      <header class="top">
        <div>
          <h1 class="dhh-page-title">{{ greeting() }}</h1>
          <p class="dhh-page-sub">
            Here's what needs attention across our {{ properties().length || '' }} houses.
          </p>
        </div>
        <form class="ask" (ngSubmit)="ask()">
          <textarea
            class="dhh-input"
            name="question"
            [(ngModel)]="question"
            rows="2"
            placeholder="Ask anything about our houses… “Which houses didn't pay in December?”"
            aria-label="Ask a question about our houses"
            (keydown.enter)="onAskEnter($event)"
          ></textarea>
          <div class="ask-actions">
            <a app-button variant="secondary" routerLink="/ask">
              <ng-icon name="heroSparkles" size="16" />
              Open chat
            </a>
            <button app-button variant="primary" type="submit">
              <ng-icon name="heroPaperAirplane" size="16" />
              Ask
            </button>
          </div>
        </form>
      </header>

      @if (loading()) {
        <p class="loading">Loading our houses…</p>
      } @else {
        @if (attention().length > 0) {
          <div class="grid">
            @for (item of attention(); track item.title + item.kind) {
              <app-card
                class="attention"
                [class.red]="item.tone === 'red'"
                [class.green]="item.tone === 'green'"
              >
                <p class="dhh-kicker">{{ item.kicker }}</p>
                <p class="big">{{ item.title }}</p>
                <p class="muted">{{ item.body }}</p>
                <div class="actions">
                  <a app-button variant="primary" [routerLink]="item.link">
                    {{ item.linkLabel }}
                  </a>
                </div>
              </app-card>
            }
          </div>
        } @else {
          <app-card class="attention green">
            <p class="dhh-kicker">All quiet</p>
            <p class="big">Nothing needs attention</p>
            <p class="muted">No leases ending soon, no vacant houses, nothing waiting on you.</p>
          </app-card>
        }

        <h2 class="section">Our houses at a glance</h2>
        <div class="grid">
          <a app-card routerLink="/properties" style="text-decoration:none;color:inherit">
            <p class="dhh-kicker">Houses</p>
            <p class="big">{{ properties().length }}</p>
            <p class="muted">{{ rentedCount() }} rented · {{ vacantCount() }} vacant</p>
          </a>
          <app-card>
            <p class="dhh-kicker">Rent coming in</p>
            <p class="big">{{ totalMonthlyRent() | currency: 'USD' : 'symbol' : '1.0-0' }}</p>
            <p class="muted">per month, when everyone's paying</p>
          </app-card>
          <app-card>
            <p class="dhh-kicker">Worth about</p>
            <p class="big">{{ totalMarketValue() | currency: 'USD' : 'symbol' : '1.0-0' }}</p>
            <p class="muted">combined estimated value</p>
          </app-card>
        </div>

        @if (canManage()) {
          <h2 class="section">LLC notes</h2>
          <p class="section-sub">Notes about the business as a whole, not one house.</p>
          <app-card>
            @if (llcNotes().length > 0) {
              <div class="timeline">
                @for (note of llcNotes(); track note.id) {
                  <a class="event" routerLink="/llc-notes">
                    <span class="dot"><ng-icon name="heroPencilSquare" size="17" /></span>
                    <span>
                      <p>{{ note.content }}</p>
                      <p class="source">{{ dateTime(note.created_at) }}</p>
                    </span>
                  </a>
                }
              </div>
            } @else {
              <p class="muted">No LLC notes yet.</p>
            }
            <div class="actions">
              <a app-button variant="secondary" routerLink="/llc-notes">
                <ng-icon name="heroPencilSquare" size="16" />
                View all LLC notes
              </a>
            </div>
          </app-card>
        }

        @if (activity().length > 0) {
          <h2 class="section">Lately</h2>
          <p class="section-sub">The most recent expenses and hours logged.</p>
          <app-card>
            <div class="timeline">
              @for (event of activity(); track event.title + event.date) {
                <a class="event" [routerLink]="event.link">
                  <span class="dot"><ng-icon [name]="event.icon" size="17" /></span>
                  <span>
                    <p>
                      <strong>{{ event.title }}</strong>
                    </p>
                    <p>{{ event.body }}</p>
                    <p class="source">{{ event.date | date: 'mediumDate' }}</p>
                  </span>
                </a>
              }
            </div>
          </app-card>
        }
      }
    </div>
  `,
})
export class DashboardPage implements OnInit {
  private readonly propertyService = inject(PropertyService);
  private readonly leaseService = inject(LeaseService);
  private readonly expenseService = inject(ExpenseService);
  private readonly statementService = inject(MonthlyStatementService);
  private readonly gpService = inject(GuaranteedPaymentService);
  private readonly notesService = inject(NotesService);
  private readonly roles = inject(RoleService);
  private readonly title = inject(Title);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly properties = signal<PropertySummary[]>([]);
  readonly leases = signal<Lease[]>([]);
  readonly recentExpenses = signal<ExpenseWithCategory[]>([]);
  readonly recentGPs = signal<GuaranteedPayment[]>([]);
  /** Manager-only inputs for vacancy costs; empty for view-only. */
  readonly allExpenses = signal<ExpenseWithCategory[]>([]);
  readonly statements = signal<MonthlyStatement[]>([]);
  readonly llcNotes = signal<Note[]>([]);
  readonly dateTime = dateTime;
  question = '';

  readonly rentedCount = computed(() => this.properties().filter((p) => p.isOccupied).length);
  readonly vacantCount = computed(() => this.properties().length - this.rentedCount());
  readonly totalMonthlyRent = computed(() =>
    this.leases()
      .filter((l) => leaseCoversDate(l, todayIso()))
      .reduce((sum, l) => sum + Number(l.monthly_rent), 0),
  );

  /** Vacancy cost per house id; only houses with no lease covering today. */
  readonly vacancyByProperty = computed(() => {
    const today = todayIso();
    const expenses = this.allExpenses().map((e) => ({
      ...e,
      categoryName: e.irs_expense_categories?.name ?? null,
    }));
    const map = new Map<string, VacancyInfo>();
    for (const property of this.properties()) {
      const info = computeVacancy(property.id, this.leases(), expenses, this.statements(), today);
      if (info) map.set(property.id, info);
    }
    return map;
  });
  readonly totalMarketValue = computed(() =>
    this.properties().reduce((sum, p) => sum + (p.latestMarketValue?.market_value ?? 0), 0),
  );

  readonly attention = computed<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    const now = Date.now();
    const byId = new Map(this.properties().map((p) => [p.id, p]));

    for (const lease of this.leases()) {
      const property = byId.get(lease.property_id);
      // Soft-deleted leases are history (e.g. an eviction), not mismatches.
      if (!property || !lease.end_date || !lease.is_active) continue;
      const end = new Date(lease.end_date + 'T00:00:00').getTime();
      const days = Math.ceil((end - now) / DAY_MS);

      if (lease.status === 'active' && days < 0) {
        items.push({
          kind: 'mismatch',
          kicker: 'Something doesn’t add up',
          title: property.address_line1,
          body: `The lease ended ${friendlyDate(lease.end_date)}, but the house still shows as rented. One of those is wrong.`,
          link: ['/properties', property.id],
          linkLabel: 'Look at this house',
          tone: 'red',
        });
      } else if (lease.status === 'active' && days <= 60) {
        items.push({
          kind: 'expiring',
          kicker: 'Lease ending soon',
          title: property.address_line1,
          body: `The lease ends ${friendlyDate(lease.end_date)} (${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}). Time to talk renewal or turnover.`,
          link: ['/properties', property.id],
          linkLabel: 'Look at this house',
          tone: 'amber',
        });
      } else if (lease.status !== 'active' && !property.isOccupied && days >= 0) {
        items.push({
          kind: 'mismatch',
          kicker: 'Something doesn’t add up',
          title: property.address_line1,
          body: `The house is marked vacant, but a lease on file runs until ${friendlyDate(lease.end_date)}. One of those is wrong.`,
          link: ['/properties', property.id],
          linkLabel: 'Look at this house',
          tone: 'red',
        });
      }
    }

    const mismatchIds = new Set(items.filter((i) => i.kind === 'mismatch').map((i) => i.title));
    for (const property of this.properties()) {
      const vacancy = this.vacancyByProperty().get(property.id);
      if (!vacancy || mismatchIds.has(property.address_line1)) continue;
      items.push({
        kind: 'vacant',
        kicker: 'Vacant house',
        title: property.address_line1,
        body: this.vacancyHeadline(vacancy),
        link: ['/properties', property.id],
        linkLabel: 'Look at this house',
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
        title: `Expense: ${expenseTitle(exp)}`,
        body: `${money(exp.amount)}${exp.properties?.address_line1 ? ` · ${exp.properties.address_line1}` : ' · LLC-wide'} · ${exp.status}`,
        date: exp.date,
        link: ['/expenses', exp.id],
      })),
      ...this.recentGPs().map((gp) => ({
        icon: 'heroClock',
        title: `Hours logged: ${gp.work_description}`,
        body: `${gp.hours_billed} hrs · $${Number(gp.amount ?? 0).toFixed(2)} · ${gp.status}`,
        date: gp.work_date,
        link: ['/guaranteed-payments', gp.id],
      })),
    ];
    return events.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  });

  readonly canManage = this.roles.canManage;

  /** Headline vacancy cost, visible on Home without drilling in. */
  private vacancyHeadline(vacancy: VacancyInfo): string {
    if (vacancy.days === null || vacancy.total === null) {
      return 'No rent coming in on this one right now.';
    }
    const days = `${vacancy.days} ${vacancy.days === 1 ? 'day' : 'days'} vacant`;
    if (!this.canManage()) {
      return vacancy.lostRent === null
        ? `${days}. No rent coming in on this one right now.`
        : `${days} · ~${moneyWhole(vacancy.lostRent)} in estimated lost rent so far.`;
    }
    const costs = vacancy.statementCosts + vacancy.turnCosts + vacancy.otherOwnerCosts;
    const lost =
      vacancy.lostRent === null
        ? 'lost rent unknown (no prior rent on file)'
        : `~${moneyWhole(vacancy.lostRent)} estimated lost rent`;
    return `${days} · ~${moneyWhole(vacancy.total)} lost so far (${lost} + ${moneyWhole(costs)} in costs).`;
  }

  greeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.ngOnInit();
  }

  ngOnInit(): void {
    this.title.setTitle('Home – DHH');
    this.propertyService.getProperties().subscribe({
      next: (properties) => {
        this.properties.set(properties);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
    this.leaseService.getAllLeases().subscribe({
      next: (leases) => this.leases.set(leases),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });

    if (this.canManage()) {
      this.expenseService.getRecentExpenses(5).subscribe({
        next: (expenses) => this.recentExpenses.set(expenses),
        error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
      });
      this.gpService.getRecentPayments(5).subscribe({
        next: (gps) => this.recentGPs.set(gps),
        error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
      });
      this.expenseService.getAllExpenses().subscribe({
        next: (expenses) => this.allExpenses.set(expenses),
        error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
      });
      this.notesService.getLlcNotes(3).subscribe({
        next: (notes) => this.llcNotes.set(notes),
        error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
      });
      this.statementService.getAll().subscribe({
        next: (statements) => this.statements.set(statements),
        error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
      });
    }
  }

  /** Asking opens the full-page AI chat with the question already sent. */
  ask(): void {
    const q = this.question.trim();
    void this.router.navigate(['/ask'], q ? { queryParams: { q } } : {});
  }

  onAskEnter(event: Event): void {
    const e = event as KeyboardEvent;
    if (!e.shiftKey) {
      e.preventDefault();
      this.ask();
    }
  }
}
