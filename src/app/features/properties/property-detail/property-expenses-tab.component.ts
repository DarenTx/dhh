import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NgIconComponent } from '@ng-icons/core';
import { ExpenseWithCategory } from '../../../core/services/expense.service';
import { PROPERTY_TAB_STYLES } from './tab-styles';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';

/** Expenses tab: YTD total + top categories for one house. */
@Component({
  selector: 'app-property-expenses-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, EmptyStateComponent, CurrencyPipe, RouterLink, NgIconComponent],
  styles: [PROPERTY_TAB_STYLES],
  template: `
    @if (loading()) {
      <p class="loading">Loading expenses…</p>
    } @else {
      <div style="margin-bottom:1rem">
        <p style="margin:0 0 0.25rem;font-size:0.8125rem;color:var(--slate-600)">
          YTD total ({{ currentYear }})
        </p>
        <p style="margin:0;font-size:1.5rem;font-weight:700;color:var(--slate-800)">
          {{ ytdTotal() | currency }}
        </p>
      </div>

      @if (topCategories().length > 0) {
        <div style="margin-bottom:1rem">
          <p style="margin:0 0 0.5rem;font-size:0.8125rem;color:var(--slate-600)">Top categories</p>
          @for (cat of topCategories(); track cat.name) {
            <div
              style="display:flex;justify-content:space-between;padding:0.375rem 0;border-bottom:1px solid var(--slate-50);font-size:0.9375rem"
            >
              <span style="color:var(--slate-700)">{{ cat.name }}</span>
              <span style="font-weight:600;color:var(--slate-800)">{{ cat.total | currency }}</span>
            </div>
          }
        </div>
      } @else {
        <app-empty-state message="No expenses recorded for this property this year." />
      }

      <a
        app-button
        variant="link"
        size="sm"
        [routerLink]="['/expenses']"
        [queryParams]="{ property: propertyId() }"
      >
        <ng-icon name="heroCreditCard" size="14" />
        View all expenses
      </a>
    }
  `,
})
export class PropertyExpensesTabComponent {
  readonly propertyId = input.required<string>();
  readonly expenses = input<ExpenseWithCategory[]>([]);
  readonly loading = input(false);
  readonly currentYear = new Date().getFullYear();

  readonly ytdTotal = computed(() =>
    this.expenses()
      .filter((e) => e.status !== 'rejected')
      .reduce((sum, e) => sum + e.amount, 0),
  );

  readonly topCategories = computed(() => {
    const totals = new Map<string, number>();
    for (const e of this.expenses().filter((e) => e.status !== 'rejected')) {
      const name = e.irs_expense_categories?.name ?? 'Other';
      totals.set(name, (totals.get(name) ?? 0) + e.amount);
    }
    return [...totals.entries()]
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 3);
  });
}
