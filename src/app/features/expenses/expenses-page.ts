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
import { from } from 'rxjs';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../../core/auth/supabase.provider';
import { ExpenseService, ExpenseWithCategory } from '../../core/services/expense.service';
import { ExpenseFormComponent } from './expense-form/expense-form.component';
import { RoleService } from '../../core/role/role.service';
import { BankService, BankAccount, BankTransaction } from '../../core/services/bank.service';
import { ApprovalService, ApprovalRequirement } from '../../core/services/approval.service';
import {
  GuaranteedPaymentService,
  GuaranteedPayment,
} from '../../core/services/guaranteed-payment.service';

interface PendingApproval {
  requirement: ApprovalRequirement;
  title: string;
  detail: string;
  amountLabel: string;
  link: string[];
}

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
  imports: [NgIconComponent, ExpenseFormComponent, RouterLink],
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
      border-bottom-color: #edf2f7;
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
    .status-pending {
      background: #fef3c7;
      color: #92400e;
    }
    .status-approved {
      background: #d1fae5;
      color: #065f46;
    }
    .status-rejected {
      background: #fee2e2;
      color: #991b1b;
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

    .btn-add {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: var(--brand-700);
      color: #fff;
      border: none;
      border-radius: 999px;
      font-size: 0.9375rem;
      font-weight: 650;
      cursor: pointer;
    }

    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.4);
      z-index: 100;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    }
    .modal {
      background: var(--card);
      border-radius: var(--radius);
      padding: 1.5rem;
      width: 100%;
      max-width: 600px;
      max-height: 90vh;
      overflow-y: auto;
    }
    .section {
      padding: 1.25rem 1.5rem 0;
    }
    .section h2 {
      font-family: inherit;
      font-size: 1.3125rem;
      margin: 0 0 0.75rem;
    }
    .approval-list {
      display: grid;
      gap: 1rem;
    }
    .approval-card .big {
      font-size: 1.3125rem;
      font-weight: 740;
      margin: 0 0 0.25rem;
    }
    .owed-items { display:flex; flex-direction:column; margin-top:0.75rem; border-top:1px solid var(--line); }
    .owed-item { display:flex; justify-content:space-between; gap:1rem; padding:0.65rem 0; border-bottom:1px solid var(--line); color:inherit; text-decoration:none; }
    .owed-item:last-child { border-bottom:none; }
    .owed-item-main { display:flex; flex-direction:column; gap:0.15rem; min-width:0; }
    .owed-item-main span { color:var(--muted); font-size:0.875rem; }
    .approval-actions {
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
      background: #fff;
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
      .bank-grid { grid-template-columns: 1fr; }
    }
    .bank-grid .big { font-size: 1.375rem; font-weight: 760; margin: 0.125rem 0 0.25rem; }
    .bank-total .big { font-size: 2.25rem; font-weight: 800; margin: 0.125rem 0 0.25rem; }
    .bank-row {
      display: flex; justify-content: space-between; gap: 1rem;
      padding: 0.625rem 0; border-bottom: 1px solid var(--line);
    }
    .bank-row:last-child { border-bottom: 0; }
    .bank-amt { font-weight: 700; white-space: nowrap; }
    .bank-amt.in { color: var(--brand-700); }
    .modal h2 {
      margin: 0 0 1.25rem;
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--ink);
    }
  `,
  template: `
    <div class="page-header">
      <div>
        <h1 class="dhh-page-title">Money</h1>
        <p class="dhh-page-sub">Only what needs a decision, up top. Details are here when you want them.</p>
      </div>
      @if (canManage()) {
        <button class="btn-add" (click)="showForm.set(true)">
          <ng-icon name="heroPlus" size="16" />
          Log expense
        </button>
      }
    </div>

    <div class="section">
      <h2>Owed to family</h2>
      @if (owedByPerson().length === 0) {
        <div class="dhh-card">
          <p style="margin:0"><strong>All settled.</strong> <span style="color:var(--muted)">Nobody is waiting on a reimbursement.</span></p>
        </div>
      } @else {
        <div class="approval-list">
          @for (person of owedByPerson(); track person.name) {
            <div class="dhh-card approval-card">
              <p class="dhh-kicker">Reimbursement owed</p>
              <p class="big">{{ person.name }} — \${{ person.total.toFixed(2) }}</p>
              <p style="color:var(--muted);margin:0">
                {{ person.count }} purchase{{ person.count === 1 ? '' : 's' }}, oldest {{ person.oldest }}.
                Pay by Relay ACH and it closes automatically, or mark paid below.
              </p>
              <div class="approval-actions">
                <button class="dhh-btn" (click)="expandedOwed.set(expandedOwed() === person.name ? null : person.name)">
                  {{ expandedOwed() === person.name ? 'Hide purchases' : 'See purchases' }}
                </button>
                <button class="dhh-btn dhh-btn--primary" (click)="markPersonReimbursed(person)">
                  <ng-icon name="heroCheck" size="15" /> Mark all reimbursed
                </button>
              </div>
              @if (expandedOwed() === person.name) {
                <div class="owed-items">
                  @for (item of person.items; track item.id) {
                    <a class="owed-item" [routerLink]="['/expenses', item.id]">
                      <span class="owed-item-main">
                        <strong>{{ item.description }}</strong>
                        <span>{{ item.date }}@if (item.properties?.address_line1) { · {{ item.properties?.address_line1 }} }@else { · LLC-wide }</span>
                      </span>
                      <strong>\${{ item.amount }}</strong>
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
          <p class="big"><a routerLink="/guaranteed-payments" style="color:inherit">Guaranteed payments</a></p>
          <p style="color:var(--muted);margin:0">family hours and payouts live there</p>
        </div>
      </div>
    </div>

    @if (bankAccounts().length > 0) {
      <div class="section">
        <h2>Relay bank</h2>
        <div class="dhh-card bank-total" style="margin-bottom:1rem">
          <p class="dhh-kicker">Total across all Relay accounts</p>
          <p class="big">\${{ bankTotal().toLocaleString('en-US', {minimumFractionDigits: 2}) }}</p>
        </div>
        <div class="bank-grid">
          @for (acct of bankAccounts(); track acct.account_id) {
            <div class="dhh-card">
              <p class="dhh-kicker">{{ shortAccount(acct.name) }} ··{{ acct.mask }}</p>
              <p class="big">\${{ Number(acct.current).toLocaleString('en-US', {minimumFractionDigits: 2}) }}</p>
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
                  · {{ t.date }} · {{ shortAccount(t.account_name) }}{{ t.pending ? ' · pending' : '' }}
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
            <div class="month-header" [class.open]="grp.open" (click)="toggleMonth(grp)">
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
              <span class="month-total">\${{ grp.total.toFixed(2) }}</span>
            </div>
            @if (grp.open) {
              <div class="expense-list">
                @for (expense of grp.expenses; track expense.id) {
                  <div class="expense-row" (click)="openDetail(expense.id)">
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
                      </span>
                    </div>
                    <div class="expense-right">
                      <span class="status-badge status-{{ expense.reimbursed_at ? 'reimbursed' : 'owed' }}">
                        {{ expense.reimbursed_at ? 'reimbursed' : 'owed' }}
                      </span>
                      <span class="expense-amount">\${{ expense.amount.toFixed(2) }}</span>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        }
      </div>
    }

    @if (showForm()) {
      <div class="modal-backdrop" (click)="showForm.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h2>Log Expense</h2>
          <app-expense-form (saved)="onSaved()" (cancelled)="showForm.set(false)" />
        </div>
      </div>
    }
  `,
})
export class ExpensesPage implements OnInit {
  private readonly expenseService = inject(ExpenseService);
  private readonly supabase = inject<SupabaseClient>(SUPABASE_CLIENT);
  private readonly roles = inject(RoleService);
  private readonly router = inject(Router);
  private readonly approvalService = inject(ApprovalService);
  private readonly gpService = inject(GuaranteedPaymentService);
  private readonly title = inject(Title);
  private readonly bankService = inject(BankService);

  readonly loading = signal(true);
  readonly showForm = signal(false);
  private readonly raw = signal<ExpenseWithCategory[]>([]);
  private readonly openMonths = signal<Set<string>>(new Set<string>());
  readonly users = signal<Map<string, string>>(new Map());
  readonly currentYear = new Date().getFullYear();
  private readonly requirements = signal<ApprovalRequirement[]>([]);
  private readonly payments = signal<GuaranteedPayment[]>([]);
  readonly actioningId = signal<string | null>(null);
  readonly rejectingId = signal<string | null>(null);
  readonly rejectReason = signal('');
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
    return Math.abs(Number(amount)).toLocaleString('en-US', { minimumFractionDigits: 2 });
  }

  readonly pendingApprovals = computed<PendingApproval[]>(() =>
    this.requirements().map((requirement) => {
      if (requirement.approvable_type === 'expense') {
        const exp = this.raw().find((e) => e.id === requirement.approvable_id);
        return {
          requirement,
          title: exp?.description ?? 'Expense',
          detail: exp
            ? `${exp.date}${exp.properties?.address_line1 ? ' · ' + exp.properties.address_line1 : ' · LLC-wide'}${exp.irs_expense_categories?.name ? ' · ' + exp.irs_expense_categories.name : ''}`
            : 'Open the details to see this expense.',
          amountLabel: exp ? `$${Number(exp.amount).toFixed(2)}` : 'Expense',
          link: ['/expenses', requirement.approvable_id],
        };
      }
      const gp = this.payments().find((g) => g.id === requirement.approvable_id);
      return {
        requirement,
        title: gp?.work_description ?? 'Guaranteed payment',
        detail: gp ? `${gp.work_date} · family hours` : 'Open the details to see these hours.',
        amountLabel: gp ? `${gp.hours_billed} hrs` : 'Hours',
        link: ['/guaranteed-payments', requirement.approvable_id],
      };
    }),
  );

  readonly owedByPerson = computed(() => {
    const map = new Map<string, { name: string; total: number; count: number; oldest: string; ids: string[]; items: ExpenseWithCategory[] }>();
    for (const e of this.raw()) {
      if (e.status === 'rejected' || e.reimbursed_at) continue;
      const name = (e.created_by && this.users().get(e.created_by)) || 'Family';
      const entry = map.get(name) ?? { name, total: 0, count: 0, oldest: e.date, ids: [], items: [] };
      entry.total += Number(e.amount);
      entry.count += 1;
      entry.oldest = entry.oldest < e.date ? entry.oldest : e.date;
      entry.ids.push(e.id);
      entry.items.push(e);
      map.set(name, entry);
    }
    return [...map.values()]
      .map((person) => ({ ...person, items: person.items.sort((a, b) => a.date.localeCompare(b.date)) }))
      .sort((a, b) => b.total - a.total);
  });

  markPersonReimbursed(person: { name: string; ids: string[] }): void {
    from(
      this.supabase
        .from('expenses')
        .update({ reimbursed_at: new Date().toISOString().slice(0, 10), reimbursed_via: 'manual' })
        .in('id', person.ids)
        .then(({ error }) => {
          if (error) throw error;
          return null;
        }),
    ).subscribe({
      next: () => {
        this.actionMessage.set(`Marked ${person.name} reimbursed.`);
        this.loadAll();
      },
      error: () => this.actionMessage.set('Could not mark reimbursed. Try again.'),
    });
  }

  readonly yearExpenses = computed(() =>
    this.raw().filter((e) => new Date(e.date + 'T00:00:00').getFullYear() === this.currentYear),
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
    const expenses = this.raw();
    const open = this.openMonths();
    const map = new Map<string, MonthGroup>();
    for (const e of expenses) {
      const d = new Date(e.date + 'T00:00:00');
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!map.has(key)) {
        map.set(key, {
          year: d.getFullYear(),
          month: d.getMonth() + 1,
          label: d.toLocaleString('default', { month: 'long', year: 'numeric' }),
          expenses: [],
          total: 0,
          open: open.has(key),
        });
      }
      const grp = map.get(key)!;
      grp.expenses.push(e);
      grp.total += Number(e.amount);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.year * 100 + b.month - (a.year * 100 + a.month),
    );
  });

  canManage(): boolean {
    return this.roles.isManagerOrAbove();
  }

  ngOnInit(): void {
    this.title.setTitle('Money – DHH');
    this.loadUsers();
    this.loadAll();
    this.loadApprovals();
    this.bankService.getAccounts().subscribe({
      next: (rows) => this.bankAccounts.set(rows),
      error: () => this.bankAccounts.set([]),
    });
    this.bankService.getRecentTransactions(20).subscribe({
      next: (rows) => this.bankTxns.set(rows),
      error: () => this.bankTxns.set([]),
    });
  }

  private loadUsers(): void {
    from(
      this.supabase
        .from('user_roles')
        .select('user_id, first_name, last_name, email')
        .then(({ data }) => {
          const map = new Map<string, string>();
          for (const u of data ?? []) {
            const name = [u.first_name, u.last_name].filter(Boolean).join(' ');
            map.set(u.user_id, name || u.email);
          }
          return map;
        }),
    ).subscribe((m) => this.users.set(m));
  }

  private loadAll(): void {
    this.expenseService.getAllExpenses().subscribe({
      next: (rows) => {
        this.raw.set(rows);
        // Auto-open the most recent month on first load (openMonths is empty)
        if (rows.length > 0 && this.openMonths().size === 0) {
          const d = new Date(rows[0].date + 'T00:00:00');
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          this.openMonths.set(new Set([key]));
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadApprovals(): void {
    this.approvalService.getPendingForMe().subscribe({
      next: (rows) => this.requirements.set(rows),
      error: () => {},
    });
    this.gpService.getAllPaymentsHistory().subscribe({
      next: (rows) => this.payments.set(rows),
      error: () => {},
    });
  }

  approve(item: PendingApproval): void {
    this.actioningId.set(item.requirement.id);
    this.approvalService.approve(item.requirement.id).subscribe({
      next: () => this.afterDecision(item, 'Approved. We’ll let everyone know.'),
      error: () => {
        this.actioningId.set(null);
        this.actionMessage.set('That approval didn’t go through. Please try again.');
      },
    });
  }

  startReject(item: PendingApproval): void {
    this.rejectingId.set(item.requirement.id);
    this.rejectReason.set('');
  }

  confirmReject(item: PendingApproval): void {
    if (!this.rejectReason().trim()) return;
    this.actioningId.set(item.requirement.id);
    this.approvalService.reject(item.requirement.id, this.rejectReason().trim()).subscribe({
      next: () => this.afterDecision(item, 'Rejected. We’ll let everyone know.'),
      error: () => {
        this.actioningId.set(null);
        this.actionMessage.set('That rejection didn’t go through. Please try again.');
      },
    });
  }

  private afterDecision(item: PendingApproval, message: string): void {
    this.requirements.update((rows) => rows.filter((r) => r.id !== item.requirement.id));
    this.actioningId.set(null);
    this.rejectingId.set(null);
    this.rejectReason.set('');
    this.actionMessage.set(message);
    this.loadAll();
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
    this.loading.set(true);
    this.raw.set([]);
    this.openMonths.set(new Set());
    this.loadAll();
  }
}
