import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { adminGuard, managerGuard } from './core/role/role.guard';
import { ShellComponent } from './layout/shell/shell.component';
import { PropertiesPage } from './features/properties/properties-page';
import { PropertyDetailPage } from './features/properties/property-detail/property-detail-page';
import { ExpensesPage } from './features/expenses/expenses-page';
import { ExpenseDetailPage } from './features/expenses/expense-detail/expense-detail-page';
import { GuaranteedPaymentsPage } from './features/guaranteed-payments/guaranteed-payments-page';
import { GuaranteedPaymentDetailPage } from './features/guaranteed-payments/guaranteed-payment-detail/guaranteed-payment-detail-page';

export const routes: Routes = [
  {
    path: 'login',
    loadChildren: () => import('./features/login/login.routes').then((m) => m.loginRoutes),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard-page').then((m) => m.DashboardPage),
      },
      { path: 'properties', component: PropertiesPage },
      {
        path: 'ask',
        loadComponent: () => import('./features/ask/ask-page').then((m) => m.AskPage),
      },
      {
        path: 'inbox',
        loadComponent: () => import('./features/inbox/inbox-page').then((m) => m.InboxPage),
      },
      { path: 'properties/:id', component: PropertyDetailPage },
      {
        path: 'tenants',
        loadComponent: () => import('./features/tenants/tenants-page').then((m) => m.TenantsPage),
      },
      {
        path: 'tenants/:id',
        loadComponent: () =>
          import('./features/tenants/tenant-detail-page').then((m) => m.TenantDetailPage),
      },
      { path: 'expenses', component: ExpensesPage, canActivate: [managerGuard] },
      { path: 'expenses/:id', component: ExpenseDetailPage, canActivate: [managerGuard] },
      {
        path: 'guaranteed-payments',
        component: GuaranteedPaymentsPage,
        canActivate: [managerGuard],
      },
      {
        path: 'guaranteed-payments/:id',
        component: GuaranteedPaymentDetailPage,
        canActivate: [managerGuard],
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/settings/settings-page').then((m) => m.SettingsPage),
        canActivate: [managerGuard],
      },
      {
        path: 'admin',
        loadComponent: () => import('./features/admin/admin-page').then((m) => m.AdminPage),
        canActivate: [adminGuard],
      },
      {
        path: 'audit',
        loadComponent: () => import('./features/audit/audit-page').then((m) => m.AuditPage),
        canActivate: [managerGuard],
      },
      {
        path: 'documents',
        loadComponent: () =>
          import('./features/documents/documents-page').then((m) => m.DocumentsPage),
      },
      {
        path: 'properties/:propertyId/inspections/:inspectionId',
        loadComponent: () =>
          import('./features/inspections/inspection-page/inspection-page.component').then(
            (m) => m.InspectionPageComponent,
          ),
        canActivate: [authGuard],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
