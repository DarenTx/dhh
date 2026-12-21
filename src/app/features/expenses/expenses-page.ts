import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { ExpenseService, ExpenseWithCategory } from '../../core/services/expense.service';
import { ExpenseFormComponent } from './expense-form/expense-form.component';
import { MileageFormComponent } from './mileage-form/mileage-form.component';
import { RoleService } from '../../core/role/role.service';
import { BankService, BankAccount, BankTransaction } from '../../core/services/bank.service';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import { AdminService } from '../../core/services/admin.service';
import { groupByMonth, money } from '../../shared/format';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import {
  GuaranteedPaymentService,
  GuaranteedPayment,
} from '../../core/services/guaranteed-payment.service';
import { HOURLY_RATE_USD, guaranteedPaymentAmount, mileageRateLabel } from '../../core/config';

interface MonthGroup {
  year: number;
  month: number;
  label: string;
  expenses: ExpenseWithCategory[];
  total: number;
  open: boolean;
}

@Component({
  selector: 'app-expenses-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ModalComponent,
    LoadErrorComponent,
    NgIconComponent,
    ExpenseFormComponent,
    MileageFormComponent,
    RouterLink,
  ],
  styles: `
    .page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.75rem;
      padding: 1.5rem 1.5rem 0;
    }
    h1 {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--ink);
    }

    .nav-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 1rem 1.5rem 0;
    }
    .nav-btn {
      background: none;
      border: none;
      cursor: pointer;
      color: var(--ink);
      display: flex;
      align-items: center;
      padding: 0.25rem;
      &:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
    }
    .month-label {
      font-size: 1rem;
      font-weight: 600;
      color: var(--ink);
      min-width: 8rem;
      text-align: center;
    }

    .accordion {
      padding: 1rem 1.5rem 4rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .month-header {
      width: 100%;
      font: inherit;
      text-align: left;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 0.625rem;
      padding: 0.875rem 1rem;
      cursor: pointer;
      user-select: none;
    }
    .month-header.open {
      border-bottom-left-radius: 0;
      border-bottom-right-radius: 0;
      border-bottom-color: var(--slate-100);
    }
    .month-info {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .month-name {
      font-weight: 600;
      color: var(--ink);
      font-size: 0.9375rem;
    }
    .month-count {
      font-size: 0.8125rem;
      color: var(--muted);
    }
    .month-total {
      font-weight: 600;
      color: var(--ink);
      font-size: 0.9375rem;
    }

    .expense-list {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding-top: 0.75rem;
    }
    .expense-row {
      text-decoration: none;
      color: inherit;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 0.5rem;
      padding: 1rem;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      cursor: pointer;
      transition:
        border-color 0.12s,
        box-shadow 0.12s;
      gap: 1rem;
      &:hover {
        border-color: var(--brand-700);
        box-shadow: 0 1px 4px rgb(0 0 0 / 0.06);
      }
    }
    .expense-left {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .expense-date {
      font-size: 0.8125rem;
      color: var(--muted);
    }
    .expense-desc {
      font-size: 1rem;
      color: var(--ink);
      font-weight: 600;
    }
    .expense-sub {
      font-size: 0.875rem;
      color: var(--muted);
    }
    .expense-right {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-shrink: 0;
    }
    .expense-amount {
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--ink);
    }
    .status-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.125rem 0.5rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 600;
    }

    .empty-state {
      padding: 3rem 1.5rem;
      text-align: center;
      color: var(--muted);
    }
    .loading {
      padding: 2rem 1.5rem;
      color: var(--muted);
    }

    .header-actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .btn-add {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: var(--brand-700);
      color: var(--white);
      border: none;
      border-radius: 999px;
      font-size: 0.9375rem;
      font-weight: 650;
      cursor: pointer;
    }

    .section {
      padding: 1.25rem 1.5rem 0;
    }
    .section h2 {
      font-family: inherit;
      font-size: 1.3125rem;
      margin: 0 0 0.75rem;
    }
    .owed-list {
      display: grid;
      gap: 1rem;
    }
    .owed-card .big {
      font-size: 1.3125rem;
      font-weight: 740;
      margin: 0 0 0.25rem;
    }
    .owed-items {
      display: flex;
      flex-direction: column;
      margin-top: 0.75rem;
      border-top: 1px solid var(--line);
    }
    .owed-item {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.65rem 0;
      border-bottom: 1px solid var(--line);
      color: inherit;
      text-decoration: none;
    }
    .owed-item:last-child {
      border-bottom: none;
    }
    .owed-item-main {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      min-width: 0;
    }
    .owed-item-main span {
      color: var(--muted);
      font-size: 0.875rem;
    }
    .owed-actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-top: 0.875rem;
      align-items: center;
    }
    .reject-reason {
      flex: 1 1 16rem;
      border: 1px solid var(--line);
      border-radius: 999px;
      padding: 0.5625rem 0.9375rem;
      font-size: 0.9375rem;
      background: var(--white);
      color: var(--ink);
    }
    .totals {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 1rem;
    }
    @media (max-width: 900px) {
      .totals {
        grid-template-columns: 1fr;
      }
    }
    .totals .big {
      font-size: 1.5rem;
      font-weight: 760;
      margin: 0.125rem 0 0.375rem;
    }
    .bank-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 1rem;
      margin-bottom: 1rem;
    }
    @media (max-width: 900px) {
      .bank-grid {
        grid-template-columns: 1fr;
      }
    }
    .bank-grid .big {
      font-size: 1.375rem;
      font-weight: 760;
      margin: 0.125rem 0 0.25rem;
    }
    .bank-total .big {
      font-size: 2.25rem;
      font-weight: 800;
      margin: 0.125rem 0 0.25rem;
    }
    .bank-row {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.625rem 0;
      border-bottom: 1px solid var(--line);
    }
    .bank-row:last-child {
      border-bottom: 0;
    }
    .bank-amt {
      font-weight: 700;
      white-space: nowrap;
    }
    .bank-amt.in {
      color: var(--brand-700);
    }
    h2 {
      margin: 0 0 1.25rem;
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--ink);
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="expenses" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="page-header">
      <div>
        <h1 class="dhh-page-title">Money</h1>
        <p class="dhh-page-sub">
          Only what needs a decision, up top. Details are here when you want them.
        </p>
      </div>
      @if (canManage()) {
        <div class="header-actions">
          <button class="btn-add" (click)="showMileageForm.set(true)">
            <ng-icon name="heroTruck" size="16" />
            Log mileage
          </button>
          <button class="btn-add" (click)="showForm.set(true)">
            <ng-icon name="heroPlus" size="16" />
            Log expense
          </button>
        </div>
      }
    </div>

    <div class="section">
      <h2>Owed to family</h2>
      @if (owedByPerson().length === 0) {
        <div class="dhh-card">
          <p style="margin:0">
            <strong>All settled.</strong>
            <span style="color:var(--muted)">Nobody is waiting on a reimbursement.</span>
          </p>
        </div>
      } @else {
        <div class="owed-list">
          @for (person of owedByPerson(); track person.name) {
            <div class="dhh-card owed-card">
              <p class="dhh-kicker">Reimbursement owed</p>
              <p class="big">{{ person.name }} — {{ money(person.total) }}</p>
              <p style="color:var(--muted);margin:0">
                {{ person.count }} item{{ person.count === 1 ? '' : 's' }} (purchases + logged hours
                at \${{ hourlyRate.toFixed(2) }}/hour), oldest {{ person.oldest }}. Pay by Relay ACH
                and it closes automatically, or mark paid below.
              </p>
              <div class="owed-actions">
                <button
                  class="dhh-btn"
                  (click)="expandedOwed.set(expandedOwed() === person.name ? null : person.name)"
                >
                  {{ expandedOwed() === person.name ? 'Hide items' : 'See items' }}
                </button>
                <button class="dhh-btn dhh-btn--primary" (click)="markPersonReimbursed(person)">
                  <ng-icon name="heroCheck" size="15" /> Mark all reimbursed
                </button>
              </div>
              @if (expandedOwed() === person.name) {
                <div class="owed-items">
                  @for (item of person.items; track item.id) {
                    <a class="owed-item" [routerLink]="item.link">
                      <span class="owed-item-main">
                        <strong>{{ item.label }}</strong>
                        <span>{{ item.date }} · {{ item.sub }}</span>
                      </span>
                      <strong>\${{ item.amount.toFixed(2) }}</strong>
                    </a>
                  }
                </div>
              }
            </div>
          }
        </div>
      }
      @if (actionMessage()) {
        <p style="color:var(--brand-700);font-weight:650">{{ actionMessage() }}</p>
      }
    </div>

    <div class="section">
      <h2>This year</h2>
      <div class="totals">
        <div class="dhh-card">
          <p class="dhh-kicker">Expenses</p>
          <p class="big">\${{ yearTotal().toFixed(0) }}</p>
          <p style="color:var(--muted);margin:0">{{ yearCount() }} entries in {{ currentYear }}</p>
        </div>
        <div class="dhh-card">
          <p class="dhh-kicker">Approved</p>
          <p class="big">\${{ yearApprovedTotal().toFixed(0) }}</p>
          <p style="color:var(--muted);margin:0">expenses approved this year</p>
        </div>
        <div class="dhh-card">
          <p class="dhh-kicker">Hours</p>
          <p class="big">
            <a routerLink="/guaranteed-payments" style="color:inherit">Guaranteed payments</a>
          </p>
          <p style="color:var(--muted);margin:0">family hours and payouts live there</p>
        </div>
      </div>
    </div>

    @if (bankAccounts().length > 0) {
      <div class="section">
        <h2>Relay bank</h2>
        <div class="dhh-card bank-total" style="margin-bottom:1rem">
          <p class="dhh-kicker">Total across all Relay accounts</p>
          <p class="big">
            {{ money(bankTotal()) }}
          </p>
        </div>
        <div class="bank-grid">
          @for (acct of bankAccounts(); track acct.account_id) {
            <div class="dhh-card">
              <p class="dhh-kicker">{{ shortAccount(acct.name) }} ··{{ acct.mask }}</p>
              <p class="big">
                {{ money(acct.current) }}
              </p>
            </div>
          }
        </div>
        <div class="dhh-card">
          <p class="dhh-kicker">Recent bank activity</p>
          @for (t of bankTxns(); track t.id) {
            <div class="bank-row">
              <span>
                {{ t.merchant_name ?? t.name }}
                <span style="color:var(--muted);font-size:0.875rem">
                  · {{ t.date }} · {{ shortAccount(t.account_name)
                  }}{{ t.pending ? ' · pending' : '' }}
                </span>
              </span>
              <span class="bank-amt" [class.in]="t.amount < 0">
                {{ t.amount < 0 ? '+' : '−' }}\${{ abs(t.amount) }}
              </span>
            </div>
          }
        </div>
      </div>
    }

    <div class="section"><h2>All expenses</h2></div>
    @if (loading()) {
      <p class="loading">Loading…</p>
    } @else {
      <div class="accordion">
        @if (months().length === 0) {
          <p class="empty-state">No expenses logged yet.</p>
        }
        @for (grp of months(); track grp.label) {
          <div>
            <button
              type="button"
              class="month-header"
              [class.open]="grp.open"
              [attr.aria-expanded]="grp.open"
              (click)="toggleMonth(grp)"
            >
              <div class="month-info">
                <ng-icon
                  name="heroChevronRight"
                  size="16"
                  [style.transform]="grp.open ? 'rotate(90deg)' : ''"
                  style="transition: transform 0.15s"
                />
                <span class="month-name">{{ grp.label }}</span>
                <span class="month-count"
                  >{{ grp.expenses.length }} expense{{ grp.expenses.length === 1 ? '' : 's' }}</span
                >
              </div>
              <span class="month-total">{{ money(grp.total) }}</span>
            </button>
            @if (grp.open) {
              <div class="expense-list">
                @for (expense of grp.expenses; track expense.id) {
                  <a class="expense-row" [routerLink]="['/expenses', expense.id]">
                    <div class="expense-left">
                      <span class="expense-date">{{ expense.date }}</span>
                      <span class="expense-desc">{{ expense.description }}</span>
                      @if (expense.created_by && users().get(expense.created_by)) {
                        <span class="expense-sub">{{ users().get(expense.created_by) }}</span>
                      }
                      <span class="expense-sub">
                        {{ expense.irs_expense_categories?.name ?? '' }}
                        @if (expense.expense_subcategories?.name) {
                          · {{ expense.expense_subcategories!.name }}
                        }
                        @if (expense.properties?.address_line1) {
                          · {{ expense.properties!.address_line1 }}
                        } @else {
                          · LLC-wide
                        }
                        @if (expense.miles !== null) {
                          · {{ expense.miles }} mi @ {{ mileageRateLabel(expense.mileage_rate!) }}
                        }
                      </span>
                    </div>
                    <div class="expense-right">
                      <span
                        class="status-badge status-{{
                          expense.reimbursed_at ? 'reimbursed' : 'owed'
                        }}"
                      >
                        {{ expense.reimbursed_at ? 'reimbursed' : 'owed' }}
                      </span>
                      <span class="expense-amount">{{ money(expense.amount) }}</span>
                    </div>
                  </a>
                }
              </div>
            }
          </div>
        }
      </div>
    }

    @if (showMileageForm()) {
      <app-modal
        label="Log mileage"
        maxWidth="600px"
        surface="card"
        radius="large"
        (closed)="showMileageForm.set(false)"
      >
        <h2>Log Mileage</h2>
        <app-mileage-form (saved)="onSaved()" (cancelled)="showMileageForm.set(false)" />
      </app-modal>
    }

    @if (showForm()) {
      <app-modal
        label="Form"
        maxWidth="600px"
        surface="card"
        radius="large"
        (closed)="showForm.set(false)"
      >
        <h2>Log Expense</h2>
        <app-expense-form (saved)="onSaved()" (cancelled)="showForm.set(false)" />
      </app-modal>
    }
  `,
})
export class ExpensesPage implements OnInit {
  private readonly expenseService = inject(ExpenseService);
  private readonly adminService = inject(AdminService);
  private readonly roles = inject(RoleService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly bankService = inject(BankService);
  private readonly gpService = inject(GuaranteedPaymentService);
  readonly hourlyRate = HOURLY_RATE_USD;
  private readonly rawGps = signal<GuaranteedPayment[]>([]);

  readonly money = money;
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly showForm = signal(false);
  readonly showMileageForm = signal(false);
  readonly mileageRateLabel = mileageRateLabel;
  private readonly allExpenses = signal<ExpenseWithCategory[]>([]);
  private readonly openMonths = signal<Set<string>>(new Set<string>());
  readonly users = signal<Map<string, string>>(new Map());
  readonly currentYear = new Date().getFullYear();
  readonly actionMessage = signal<string | null>(null);
  readonly expandedOwed = signal<string | null>(null);
  readonly bankAccounts = signal<BankAccount[]>([]);
  readonly bankTxns = signal<BankTransaction[]>([]);
  readonly bankTotal = computed(() =>
    this.bankAccounts().reduce((sum, a) => sum + Number(a.current ?? 0), 0),
  );
  readonly Number = Number;

  shortAccount(name: string): string {
    return name.replace('Dahl Heritage Homes - ', '');
  }

  abs(amount: number): string {
    return money(Math.abs(Number(amount))).slice(1);
  }

  readonly owedByPerson = computed(() => {
    interface OwedItem {
      id: string;
      label: string;
      date: string;
      sub: string;
      amount: number;
      link: string[];
    }
    const map = new Map<
      string,
      {
        name: string;
        total: number;
        count: number;
        oldest: string;
        ids: string[];
        gpIds: string[];
        items: OwedItem[];
      }
    >();
    const add = (
      name: string,
      date: string,
      amount: number,
      item: OwedItem,
      kind: 'expense' | 'gp',
    ) => {
      const entry = map.get(name) ?? {
        name,
        total: 0,
        count: 0,
        oldest: date,
        ids: [],
        gpIds: [],
        items: [],
      };
      entry.total += amount;
      entry.count += 1;
      entry.oldest = entry.oldest < date ? entry.oldest : date;
      (kind === 'expense' ? entry.ids : entry.gpIds).push(item.id);
      entry.items.push(item);
      map.set(name, entry);
    };
    for (const e of this.allExpenses()) {
      if (e.status === 'rejected' || e.reimbursed_at) continue;
      const name = (e.created_by && this.users().get(e.created_by)) || 'Family';
      add(
        name,
        e.date,
        Number(e.amount),
        {
          id: e.id,
          label: e.description,
          date: e.date,
          sub:
            e.miles != null
              ? `${e.miles} mi @ ${mileageRateLabel(Number(e.mileage_rate))} · ${e.properties?.address_line1 ?? 'LLC-wide'}`
              : (e.properties?.address_line1 ?? 'LLC-wide'),
          amount: Number(e.amount),
          link: ['/expenses', e.id],
        },
        'expense',
      );
    }
    for (const gp of this.rawGps()) {
      if (gp.status === 'rejected' || gp.reimbursed_at) continue;
      const name = (gp.created_by && this.users().get(gp.created_by)) || 'Family';
      const amount =
        gp.amount != null
          ? Number(gp.amount)
          : guaranteedPaymentAmount(
              Number(gp.hours_billed),
              Number(gp.hourly_rate ?? HOURLY_RATE_USD),
            );
      add(
        name,
        gp.work_date,
        amount,
        {
          id: gp.id,
          label: gp.work_description,
          date: gp.work_date,
          sub: `${gp.hours_billed} hrs logged`,
          amount,
          link: ['/guaranteed-payments', gp.id],
        },
        'gp',
      );
    }
    return [...map.values()]
      .map((person) => ({
        ...person,
        items: person.items.sort((a, b) => a.date.localeCompare(b.date)),
      }))
      .sort((a, b) => b.total - a.total);
  });

  markPersonReimbursed(person: { name: string; ids: string[]; gpIds: string[] }): void {
    this.expenseService.markReimbursed(person.ids).subscribe({
      next: () =>
        this.gpService.markReimbursed(person.gpIds).subscribe({
          next: () => {
            this.actionMessage.set(`Marked ${person.name} reimbursed.`);
            this.loadAll();
          },
          error: () => this.actionMessage.set('Could not mark hours paid. Try again.'),
        }),
      error: () => this.actionMessage.set('Could not mark reimbursed. Try again.'),
    });
  }

  readonly yearExpenses = computed(() =>
    this.allExpenses().filter(
      (e) => new Date(e.date + 'T00:00:00').getFullYear() === this.currentYear,
    ),
  );
  readonly yearTotal = computed(() =>
    this.yearExpenses()
      .filter((e) => e.status !== 'rejected')
      .reduce((sum, e) => sum + Number(e.amount), 0),
  );
  readonly yearApprovedTotal = computed(() =>
    this.yearExpenses()
      .filter((e) => e.status === 'approved')
      .reduce((sum, e) => sum + Number(e.amount), 0),
  );
  readonly yearCount = computed(() => this.yearExpenses().length);

  readonly months = computed<MonthGroup[]>(() => {
    const open = this.openMonths();
    return groupByMonth(this.allExpenses(), (e) => e.date).map((g) => ({
      year: Number(g.key.slice(0, 4)),
      month: Number(g.key.slice(5, 7)),
      label: g.label,
      expenses: g.items,
      total: g.items.reduce((sum, e) => sum + Number(e.amount), 0),
      open: open.has(g.key),
    }));
  });

  readonly canManage = this.roles.canManage;

  retryLoad(): void {
    this.loadError.set(null);
    this.loadAll();
    this.loadUsers();
  }

  ngOnInit(): void {
    this.title.setTitle('Money – DHH');
    this.loadUsers();
    this.loadAll();
    this.bankService.getAccounts().subscribe({
      next: (rows) => this.bankAccounts.set(rows),
      error: (err) => {
        this.bankAccounts.set([]);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
    this.bankService.getRecentTransactions(20).subscribe({
      next: (rows) => this.bankTxns.set(rows),
      error: (err) => {
        this.bankTxns.set([]);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  private loadUsers(): void {
    this.adminService.getUserNameMap().subscribe({
      next: (m) => this.users.set(m),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
  }

  private loadAll(): void {
    this.gpService.getAllPaymentsHistory().subscribe({
      next: (rows) => this.rawGps.set(rows),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
    this.expenseService.getAllExpenses().subscribe({
      next: (rows) => {
        this.allExpenses.set(rows);
        // Auto-open the most recent month on first load (openMonths is empty)
        if (rows.length > 0 && this.openMonths().size === 0) {
          const d = new Date(rows[0].date + 'T00:00:00');
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          this.openMonths.set(new Set([key]));
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  toggleMonth(grp: MonthGroup): void {
    const key = `${grp.year}-${String(grp.month).padStart(2, '0')}`;
    this.openMonths.update((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  openDetail(id: string): void {
    this.router.navigate(['/expenses', id]);
  }

  onSaved(): void {
    this.showForm.set(false);
    this.showMileageForm.set(false);
    this.loading.set(true);
    this.allExpenses.set([]);
    this.openMonths.set(new Set());
    this.loadAll();
  }
}
