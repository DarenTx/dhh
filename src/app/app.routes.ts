import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { adminGuard, managerGuard } from './core/role/role.guard';
import { ShellComponent } from './layout/shell/shell.component';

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
      {
        path: 'properties',
        loadComponent: () =>
          import('./features/properties/properties-page').then((m) => m.PropertiesPage),
      },
      {
        path: 'ask',
        loadComponent: () => import('./features/ask/ask-page').then((m) => m.AskPage),
      },
      {
        path: 'inbox',
        loadComponent: () => import('./features/inbox/inbox-page').then((m) => m.InboxPage),
        canActivate: [managerGuard],
      },
      {
        path: 'properties/:id',
        loadComponent: () =>
          import('./features/properties/property-detail/property-detail-page').then(
            (m) => m.PropertyDetailPage,
          ),
      },
      {
        path: 'tenants',
        loadComponent: () => import('./features/tenants/tenants-page').then((m) => m.TenantsPage),
      },
      {
        path: 'tenants/:id',
        loadComponent: () =>
          import('./features/tenants/tenant-detail-page').then((m) => m.TenantDetailPage),
      },
      {
        path: 'expenses',
        loadComponent: () =>
          import('./features/expenses/expenses-page').then((m) => m.ExpensesPage),
        canActivate: [managerGuard],
      },
      {
        path: 'expenses/:id',
        loadComponent: () =>
          import('./features/expenses/expense-detail/expense-detail-page').then(
            (m) => m.ExpenseDetailPage,
          ),
        canActivate: [managerGuard],
      },
      {
        path: 'guaranteed-payments',
        loadComponent: () =>
          import('./features/guaranteed-payments/guaranteed-payments-page').then(
            (m) => m.GuaranteedPaymentsPage,
          ),
        canActivate: [managerGuard],
      },
      {
        path: 'guaranteed-payments/:id',
        loadComponent: () =>
          import('./features/guaranteed-payments/guaranteed-payment-detail/guaranteed-payment-detail-page').then(
            (m) => m.GuaranteedPaymentDetailPage,
          ),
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
        path: 'llc-notes',
        loadComponent: () =>
          import('./features/llc-notes/llc-notes-page').then((m) => m.LlcNotesPage),
        canActivate: [managerGuard],
      },
      {
        path: 'documents',
        loadComponent: () =>
          import('./features/documents/documents-page').then((m) => m.DocumentsPage),
        canActivate: [managerGuard],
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
