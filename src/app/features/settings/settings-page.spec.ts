import { TestBed } from '@angular/core/testing';
import { describe, it, expect, vi } from 'vitest';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SettingsPage } from './settings-page';
import {
  ExpenseCategoryService,
  IrsCategory,
  ExpenseSubcategory,
} from '../../core/services/expense-category.service';
import { SUPABASE_CLIENT } from '../../core/auth/supabase.provider';

const mockCategory: IrsCategory = { id: 1, name: 'Advertising' };

const mockSub: ExpenseSubcategory = {
  id: 'sub-1',
  irs_category_id: 1,
  name: 'Facebook Ads',
  is_active: true,
  created_at: '2024-01-01T00:00:00Z',
};

function makeSettingsService(
  overrides: Partial<Record<keyof ExpenseCategoryService, unknown>> = {},
) {
  return {
    getCategories: vi.fn().mockReturnValue(of([mockCategory])),
    getSubcategories: vi.fn().mockReturnValue(of([mockSub])),
    addSubcategory: vi.fn().mockReturnValue(of(undefined)),
    disableSubcategory: vi.fn().mockReturnValue(of(undefined)),
    ...overrides,
  };
}

async function createFixture(serviceOverrides: Parameters<typeof makeSettingsService>[0] = {}) {
  const expenseCategoryService = makeSettingsService(serviceOverrides);

  await TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ExpenseCategoryService, useValue: expenseCategoryService },
      {
        provide: SUPABASE_CLIENT,
        useValue: {
          auth: {
            onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
          },
        },
      },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(SettingsPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, expenseCategoryService };
}

describe('SettingsPage', () => {
  it('creates without error', async () => {
    const { component } = await createFixture();
    expect(component).toBeTruthy();
  });

  it('loads IRS categories on init', async () => {
    const { component } = await createFixture();
    expect(component.categories()).toHaveLength(1);
    expect(component.categories()[0].name).toBe('Advertising');
  });

  it('toggleCategory expands a category and loads its subcategories', async () => {
    const { component, expenseCategoryService } = await createFixture();
    component.toggleCategory(1);
    expect(component.expandedCategory()).toBe(1);
    expect(expenseCategoryService.getSubcategories).toHaveBeenCalledWith(1);
    expect(component.subcategories()[1]).toHaveLength(1);
  });

  it('toggleCategory collapses when called again', async () => {
    const { component } = await createFixture();
    component.toggleCategory(1);
    component.toggleCategory(1);
    expect(component.expandedCategory()).toBeNull();
  });

  it('addSub does nothing when newSubName is empty', async () => {
    const { component, expenseCategoryService } = await createFixture();
    component.newSubName = '   ';
    component.addSub(1);
    expect(expenseCategoryService.addSubcategory).not.toHaveBeenCalled();
  });
});
