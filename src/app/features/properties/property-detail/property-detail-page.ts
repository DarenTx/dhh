import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { DecimalPipe, CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { NgIconComponent } from '@ng-icons/core';
import {
  Property,
  PropertySummary,
  PropertyService,
} from '../../../core/services/property.service';
import { Lease, LeaseService } from '../../../core/services/lease.service';
import { Tenant, TenantService } from '../../../core/services/tenant.service';
import { RoleService } from '../../../core/role/role.service';
import { ExpenseService, ExpenseWithCategory } from '../../../core/services/expense.service';
import { NotesSectionComponent } from '../../../shared/components/notes-section/notes-section.component';
import {
  DocumentService,
  HouseDocumentWithProperty,
} from '../../../core/services/document.service';
import { DocumentUploadWizardComponent } from '../../documents/document-upload-wizard/document-upload-wizard.component';
import { DocumentEditModalComponent } from '../../documents/document-edit-modal/document-edit-modal.component';
import { PropertyFormComponent } from '../property-form/property-form.component';
import { LeaseFormComponent } from '../lease-form/lease-form.component';
import { LeaseTenantFormComponent } from '../lease-tenant-form/lease-tenant-form.component';
import { NewTenancyWizardComponent } from '../new-tenancy-wizard/new-tenancy-wizard.component';
import { MarketValueFormComponent } from '../market-value-form/market-value-form.component';
import {
  PropertyMarketValue,
  PropertyMarketValueService,
} from '../../../core/services/property-market-value.service';
import { PropertyStorageService } from '../../../core/services/property-storage.service';
import { InspectionsTabComponent } from '../../inspections/inspections-tab/inspections-tab.component';
import { NotesService, Note } from '../../../core/services/notes.service';
import { InspectionService } from '../../../core/services/inspection.service';
import { BUCKETS } from '../../../core/services/storage-primitives';
import { InspectionWithRollup } from '../../inspections/inspection.types';
import {
  MonthlyStatement,
  MonthlyStatementService,
} from '../../../core/services/monthly-statement.service';
import { LoadErrorComponent } from '../../../shared/components/load-error/load-error.component';
import { money, moneyWhole } from '../../../shared/format';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { HouseStoryComponent, TimelineEvent } from './house-story.component';
import { PropertyExpensesTabComponent } from './property-expenses-tab.component';
import { PropertyMarketValuesTabComponent } from './property-market-values-tab.component';
import { PropertyDocumentsTabComponent } from './property-documents-tab.component';
import { LeaseCardComponent } from './lease-card.component';

type TabId =
  'overview' | 'leases' | 'notes' | 'expenses' | 'market-values' | 'documents' | 'inspections';

const TABS: { id: TabId; label: string; managerOnly?: boolean }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'leases', label: 'Leases' },
  { id: 'expenses', label: 'Expenses', managerOnly: true },
  { id: 'documents', label: 'Documents' },
  { id: 'notes', label: 'Notes' },
  { id: 'market-values', label: 'Market Values' },
  { id: 'inspections', label: 'Inspections' },
];

@Component({
  selector: 'app-property-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LeaseCardComponent,
    PropertyDocumentsTabComponent,
    PropertyMarketValuesTabComponent,
    PropertyExpensesTabComponent,
    HouseStoryComponent,
    ModalComponent,
    ConfirmDialogComponent,
    LoadErrorComponent,
    RouterLink,
    DecimalPipe,
    CurrencyPipe,
    DatePipe,
    TitleCasePipe,
    NgIconComponent,
    NotesSectionComponent,
    DocumentUploadWizardComponent,
    DocumentEditModalComponent,
    PropertyFormComponent,
    LeaseFormComponent,
    LeaseTenantFormComponent,
    NewTenancyWizardComponent,
    MarketValueFormComponent,
    InspectionsTabComponent,
  ],
  styles: `
    .breadcrumb {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 1rem 1.5rem 0;
      font-size: 0.875rem;
      color: var(--slate-500);

      a {
        color: var(--blue-700);
        text-decoration: none;
        &:hover {
          text-decoration: underline;
        }
      }
    }

    .header {
      padding: 0.75rem 1.5rem 0;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .header-main {
      display: flex;
      align-items: flex-start;
      gap: 1rem;
      min-width: 0;
      flex: 1;
    }

    .header-photo {
      width: 200px;
      height: 148px;
      object-fit: cover;
      border-radius: 0.875rem;
      border: 1px solid var(--slate-200);
      background: var(--slate-100);
      display: block;
      flex-shrink: 0;
    }

    .header-photo-button {
      padding: 0;
      border: none;
      background: none;
      cursor: zoom-in;
      border-radius: 0.875rem;
      flex-shrink: 0;
    }

    .header-photo-button:focus-visible {
      outline: 2px solid var(--blue-700);
      outline-offset: 3px;
    }

    .header-photo-button:hover .header-photo {
      box-shadow: 0 6px 18px rgb(0 0 0 / 0.14);
    }

    .header-photo-placeholder {
      width: 200px;
      height: 148px;
      border-radius: 0.875rem;
      border: 1px solid var(--slate-200);
      background: linear-gradient(135deg, var(--slate-50), var(--slate-100));
      color: var(--slate-600);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .header-copy {
      min-width: 0;
    }

    h1 {
      margin: 0;
      font-size: 1.375rem;
      font-weight: 700;
      color: var(--slate-800);
    }

    .sub {
      margin: 0;
      font-size: 0.9375rem;
      color: var(--slate-500);
    }

    .overview-row {
      display: flex;
      gap: 1rem;
      align-items: flex-start;
      margin-bottom: 1.25rem;
      flex-wrap: wrap;
    }

    .overview-summary {
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.75rem;
      padding: 1.25rem;
      display: grid;
      gap: 0.875rem;
      flex: 1 1 280px;
      min-width: 0;
    }

    .hero-stat-label {
      margin: 0 0 0.25rem;
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--slate-500);
    }

    .hero-stat-value {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--slate-800);
    }

    .hero-stat-meta {
      margin: 0.2rem 0 0;
      font-size: 0.8125rem;
      color: var(--slate-500);
    }

    .badge {
      font-size: 0.75rem;
      font-weight: 600;
      padding: 0.2rem 0.5rem;
      border-radius: 9999px;
      align-self: flex-start;
    }

    .badge-occupied {
      background: var(--green-border);
      color: var(--green-800);
    }
    .badge-vacant {
      background: var(--danger-bg-soft);
      color: var(--danger-deep);
    }

    .tab-bar {
      display: flex;
      gap: 0;
      border-bottom: 1px solid var(--slate-200);
      padding: 0 1.5rem;
      margin-top: 1rem;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;
      -ms-overflow-style: none;
    }

    .tab-bar::-webkit-scrollbar {
      display: none;
    }

    .tab-btn {
      padding: 0.625rem 1rem;
      background: none;
      border: none;
      border-bottom: 2px solid transparent;
      font-size: 0.9375rem;
      font-weight: 500;
      color: var(--slate-500);
      cursor: pointer;
      white-space: nowrap;
      transition:
        color 0.15s,
        border-color 0.15s;
      margin-bottom: -1px;

      &:hover {
        color: var(--slate-800);
      }
      &.active {
        color: var(--blue-700);
        border-bottom-color: var(--blue-700);
      }
    }

    .tab-content {
      padding: 1.5rem;
      padding-bottom: 4rem;
    }

    .overview-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem 2rem;
      max-width: 480px;
    }

    @media (max-width: 400px) {
      .overview-grid {
        grid-template-columns: 1fr;
      }
    }

    .detail-label {
      font-size: 0.8125rem;
      color: var(--slate-600);
      margin: 0;
    }
    .detail-value {
      font-size: 1rem;
      color: var(--slate-800);
      margin: 0;
      font-weight: 500;
    }

    .action-bar {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 1rem;
    }

    .btn-primary {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: var(--blue-700);
      color: var(--white);
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      font-weight: 500;
      cursor: pointer;

      &:hover {
        background: var(--blue-800);
      }
    }

    .btn-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.375rem;
      min-height: 2.25rem;
      padding: 0.375rem 0.75rem;
      font-size: 0.875rem;
      font-weight: 600;
      border: 1px solid var(--slate-200);
      border-radius: 0.375rem;
      background: var(--white);
      cursor: pointer;
      color: var(--slate-700);
      &:hover {
        background: var(--slate-50);
      }
    }

    .btn-icon-primary {
      color: var(--blue-700);
      border-color: var(--blue-200);
      &:hover {
        background: var(--blue-100);
      }
    }

    .btn-icon-danger {
      color: var(--danger);
      border-color: var(--danger-bg-soft);
      &:hover {
        background: var(--danger-soft);
      }
    }

    .lease-card,
    .tenant-card {
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.5rem;
      padding: 1rem;
      margin-bottom: 0.75rem;
    }

    .lease-card h3,
    .tenant-card h3 {
      margin: 0 0 0.5rem;
      font-size: 1rem;
      font-weight: 600;
      color: var(--slate-800);
    }

    .lease-meta,
    .tenant-meta {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 0.5rem 1.5rem;
      font-size: 0.875rem;
      color: var(--slate-500);
    }

    .doc-link {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      margin-top: 0.75rem;
      font-size: 0.875rem;
      color: var(--blue-700);
      text-decoration: none;
      font-weight: 500;
    }

    .doc-link:hover {
      text-decoration: underline;
    }

    .loading {
      color: var(--slate-500);
    }
    .empty {
      color: var(--slate-600);
    }

    h2 {
      margin: 0 0 1.25rem;
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--slate-800);
    }

    .image-preview-modal {
      background: rgb(17 24 39 / 0.94);
      border-radius: 1rem;
      padding: 1rem;
      width: min(96vw, 1080px);
      max-height: 90vh;
      display: grid;
      gap: 0.75rem;
    }

    .image-preview-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      color: var(--white);
    }

    .image-preview-title {
      margin: 0;
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--white);
    }

    .image-preview-close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 9999px;
      border: 1px solid rgb(255 255 255 / 0.18);
      background: rgb(255 255 255 / 0.08);
      color: var(--white);
      cursor: pointer;
    }

    .image-preview-close:hover {
      background: rgb(255 255 255 / 0.14);
    }

    .image-preview-body {
      overflow: auto;
      display: flex;
      justify-content: center;
    }

    .image-preview-photo {
      max-width: 100%;
      max-height: calc(90vh - 92px);
      object-fit: contain;
      border-radius: 0.75rem;
      background: var(--slate-950);
    }

    .overview-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.25rem;
    }

    .overview-tenants {
      margin-top: 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }

    .overview-tenant-row {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      font-size: 0.9375rem;
      color: var(--slate-800);
    }

    .overview-tenant-meta {
      font-size: 0.8125rem;
      color: var(--slate-500);
    }

    .btn-ghost {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.25rem 0.6rem;
      background: none;
      border: 1px solid var(--slate-200);
      border-radius: 0.375rem;
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--slate-700);
      cursor: pointer;

      &:hover {
        background: var(--slate-50);
      }
    }

    @media (max-width: 820px) {
      .header-main {
        width: 100%;
      }
    }

    .details-heading {
      padding: 1.5rem 1.5rem 0;
      font-family: inherit;
      font-size: 1.3125rem;
      margin: 0;
    }
    .details-sub {
      padding: 0.25rem 1.5rem 0;
      color: var(--muted);
      margin: 0;
    }

    @media (max-width: 560px) {
      .header-main {
        flex-direction: column;
      }

      .header-photo,
      .header-photo-placeholder {
        width: 100%;
        height: auto;
        aspect-ratio: 16 / 9;
      }
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="this house" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <nav class="breadcrumb">
      <a routerLink="/properties">Houses</a>
      <span>/</span>
      <span>{{ property()?.address_line1 ?? 'Loading…' }}</span>
    </nav>

    @if (loading()) {
      <p style="padding: 2rem 1.5rem; color: var(--slate-500);">Loading…</p>
    } @else if (!property()) {
      <p style="padding: 2rem 1.5rem; color: var(--danger);">Property not found.</p>
    } @else {
      <div class="header">
        <div class="header-main">
          @if (coverPhotoUrl()) {
            <button
              type="button"
              class="header-photo-button"
              (click)="openImagePreview()"
              [attr.aria-label]="'Open larger image for ' + property()!.address_line1"
            >
              <img
                class="header-photo"
                [src]="coverPhotoUrl()!"
                [alt]="property()!.address_line1"
              />
            </button>
          } @else {
            <div class="header-photo-placeholder">
              <ng-icon name="heroBuildingOffice2" size="40" />
            </div>
          }

          <div class="header-copy">
            <h1>{{ property()!.address_line1 }}</h1>
            <p class="sub">{{ property()!.city }}, {{ property()!.state }} {{ property()!.zip }}</p>
            <div
              style="margin-top:0.5rem;display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;"
            >
              @if (property()!.isOccupied) {
                <span class="badge badge-occupied">Rented</span>
              } @else {
                <span class="badge badge-vacant">Vacant</span>
              }
              @if (canManage()) {
                <button
                  class="btn-primary"
                  style="padding:0.3rem 0.75rem;font-size:0.875rem"
                  (click)="editProperty()"
                >
                  <ng-icon name="heroPencilSquare" size="15" />
                  Edit Property
                </button>
              }
            </div>
          </div>
        </div>
      </div>

      <app-house-story
        [property]="property()!"
        [activeLease]="activeLease()"
        [activeLeaseTenants]="activeLeaseTenants()"
        [statements]="statements()"
        [timeline]="timeline()"
        [canManage]="canManage()"
      />

      <h2 class="details-heading">Details &amp; editing</h2>
      <p class="details-sub">The full records, for when you need them.</p>

      <!-- Tab bar -->
      <div class="tab-bar">
        @for (tab of visibleTabs(); track tab.id) {
          <button
            class="tab-btn"
            [class.active]="activeTab() === tab.id"
            (click)="activeTab.set(tab.id)"
          >
            {{ tab.label }}
          </button>
        }
      </div>

      <!-- Tab content -->
      <div class="tab-content">
        @switch (activeTab()) {
          @case ('overview') {
            <div class="overview-row">
              <!-- Active lease -->
              @if (leasesLoading() || tenantsLoading()) {
                <div class="lease-card" style="flex:1 1 280px;margin-bottom:0">
                  <p class="loading" style="margin:0">Loading…</p>
                </div>
              } @else if (activeLease()) {
                <app-lease-card
                  [lease]="activeLease()!"
                  [tenants]="activeLeaseTenants()"
                  [documentLink]="leaseDocumentLinks()[activeLease()!.id] ?? null"
                  [canManage]="canManage()"
                  [compact]="true"
                  (editLease)="editLease($event)"
                  (editTenants)="editTenants($event)"
                />
              } @else {
                <div class="lease-card" style="flex:1 1 280px;margin-bottom:0">
                  <p style="margin:0;color:var(--slate-600);font-size:0.9375rem">No active lease</p>
                  @if (canManage()) {
                    <button
                      class="btn-primary"
                      style="margin-top:0.5rem"
                      (click)="startNewTenancy()"
                    >
                      <ng-icon name="heroPlus" size="16" />
                      Start New Tenancy
                    </button>
                  }
                </div>
              }

              <!-- Card 2: Property profile -->
              <section class="overview-summary">
                <div>
                  <p class="hero-stat-label">Latest market value</p>
                  <p class="hero-stat-value">
                    @if (property()!.latestMarketValue) {
                      {{
                        property()!.latestMarketValue!.market_value
                          | currency: 'USD' : 'symbol' : '1.0-0'
                      }}
                    } @else {
                      No estimate yet
                    }
                  </p>
                  @if (property()!.latestMarketValue) {
                    <p class="hero-stat-meta">
                      {{ marketValueSourceLabel(property()!.latestMarketValue!.source) }} on
                      {{ property()!.latestMarketValue!.value_date | date: 'mediumDate' }}
                    </p>
                  }
                </div>

                <div>
                  <p class="hero-stat-label">Property profile</p>
                  <p class="hero-stat-value">
                    {{ property()!.bedrooms ?? '—' }} bd · {{ property()!.bathrooms ?? '—' }} ba ·
                    @if (property()!.square_footage) {
                      {{ property()!.square_footage | number }} sq ft
                    } @else {
                      — sq ft
                    }
                  </p>
                </div>

                @if (property()!.year_built) {
                  <div>
                    <p class="hero-stat-label">Year built</p>
                    <p class="hero-stat-value">{{ property()!.year_built }}</p>
                  </div>
                }
              </section>
            </div>
          }

          @case ('leases') {
            @if (canManage()) {
              <div class="action-bar">
                <button class="btn-primary" (click)="addLease()">
                  <ng-icon name="heroPlus" size="16" />
                  Add lease
                </button>
              </div>
            }
            @if (leasesLoading()) {
              <p class="loading">Loading leases…</p>
            } @else if (leases().length === 0) {
              <p class="empty">No leases on record.</p>
            } @else {
              @for (lease of leases(); track lease.id) {
                <app-lease-card
                  [lease]="lease"
                  [tenants]="leaseTenants()[lease.id] ?? []"
                  [tenantsLoading]="tenantsLoading()"
                  [documentLink]="leaseDocumentLinks()[lease.id] ?? null"
                  [canManage]="canManage()"
                  (editLease)="editLease($event)"
                  (editTenants)="editTenants($event)"
                />
              }
            }
          }

          @case ('notes') {
            @if (property()) {
              <app-notes-section entityType="property" [entityId]="property()!.id" />
            }
          }

          @case ('expenses') {
            <app-property-expenses-tab
              [propertyId]="property()!.id"
              [expenses]="propertyExpenses()"
              [loading]="expensesLoading()"
            />
          }

          @case ('market-values') {
            <app-property-market-values-tab
              [values]="marketValues()"
              [loading]="marketValuesLoading()"
              [canManage]="canManage()"
              (add)="addMarketValue()"
              (edit)="editMarketValue($event)"
            />
          }

          @case ('documents') {
            <app-property-documents-tab
              [documents]="propertyDocs()"
              [loading]="propertyDocsLoading()"
              [canManage]="canManage()"
              (add)="showDocumentWizard.set(true)"
              (edit)="editingPropertyDoc.set($event)"
              (delete)="onDeletePropertyDoc($event)"
            />
          }

          @case ('inspections') {
            <app-inspections-tab
              [propertyId]="property()!.id"
              [bedrooms]="property()!.bedrooms"
              [bathrooms]="property()!.bathrooms"
              [leases]="leases()"
            />
          }
        }
      </div>
    }

    <!-- Edit property modal -->
    @if (showPropertyForm()) {
      <app-modal label="Edit property" maxWidth="560px" (closed)="showPropertyForm.set(false)">
        <h2>Edit property</h2>
        <app-property-form
          [property]="property()"
          (saved)="onPropertySaved($event)"
          (cancelled)="showPropertyForm.set(false)"
        />
      </app-modal>
    }

    <!-- Add lease modal -->
    @if (showLeaseForm()) {
      <app-modal label="Lease form" maxWidth="560px" (closed)="closeLeaseForm()">
        <h2>{{ editingLease() ? 'Edit lease' : 'Add lease' }}</h2>
        <app-lease-form
          [lease]="editingLease()"
          [propertyId]="property()!.id"
          (saved)="onLeaseSaved($event)"
          (cancelled)="closeLeaseForm()"
        />
      </app-modal>
    }

    <!-- Manage lease tenants modal -->
    @if (showLeaseTenantForm() && editingLeaseTenants()) {
      <app-modal label="Manage tenants" maxWidth="560px" (closed)="closeLeaseTenantForm()">
        <h2>Manage tenants — {{ editingLeaseTenants()!.status | titlecase }} lease</h2>
        <app-lease-tenant-form
          [lease]="editingLeaseTenants()!"
          (done)="closeLeaseTenantForm()"
          (changed)="onLeaseTenantChanged(editingLeaseTenants()!, $event)"
        />
      </app-modal>
    }

    <!-- New tenancy wizard modal -->
    @if (showWizard()) {
      <app-modal label="Upload document" maxWidth="560px" (closed)="showWizard.set(false)">
        <h2>Start new tenancy</h2>
        <app-new-tenancy-wizard
          [propertyId]="property()!.id"
          (saved)="onWizardSaved($event)"
          (cancelled)="showWizard.set(false)"
        />
      </app-modal>
    }

    <!-- Market value form modal -->
    @if (showMarketValueForm()) {
      <app-modal label="Market value" maxWidth="560px" (closed)="showMarketValueForm.set(false)">
        <h2>{{ editingMarketValue() ? 'Edit market value' : 'Add market value' }}</h2>
        <app-market-value-form
          [propertyId]="property()!.id"
          [marketValue]="editingMarketValue()"
          (saved)="onMarketValueSaved($event)"
          (cancelled)="showMarketValueForm.set(false)"
        />
      </app-modal>
    }

    <!-- HouseDocument upload wizard modal -->
    @if (showDocumentWizard()) {
      <app-modal label="Upload document" maxWidth="560px" (closed)="showDocumentWizard.set(false)">
        <app-document-upload-wizard
          (saved)="onPropertyDocSaved()"
          (cancelled)="showDocumentWizard.set(false)"
        />
      </app-modal>
    }

    <!-- HouseDocument edit modal -->
    @if (editingPropertyDoc()) {
      <app-modal label="Edit document" maxWidth="560px" (closed)="editingPropertyDoc.set(null)">
        <app-document-edit-modal
          [document]="editingPropertyDoc()!"
          (saved)="onPropertyDocEditSaved()"
          (cancelled)="editingPropertyDoc.set(null)"
        />
      </app-modal>
    }

    @if (pendingDeleteDoc()) {
      <app-confirm-dialog
        title="Delete document?"
        (confirmed)="confirmDeletePropertyDoc()"
        (cancelled)="pendingDeleteDoc.set(null)"
      >
        Delete "{{ pendingDeleteDoc()!.title }}"? This action cannot be undone.
      </app-confirm-dialog>
    }

    @if (showImagePreview() && coverPhotoUrl()) {
      <app-modal
        label="Image preview"
        maxWidth="1080px"
        [bare]="true"
        (closed)="closeImagePreview()"
      >
        <div class="image-preview-header">
          <p class="image-preview-title">{{ property()!.address_line1 }}</p>
          <button
            type="button"
            class="image-preview-close"
            (click)="closeImagePreview()"
            aria-label="Close image preview"
          >
            <ng-icon name="heroXMark" size="18" />
          </button>
        </div>

        <div class="image-preview-body">
          <img
            class="image-preview-photo"
            [src]="coverPhotoUrl()!"
            [alt]="property()!.address_line1"
          />
        </div>
      </app-modal>
    }
  `,
})
export class PropertyDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly propertyService = inject(PropertyService);
  private readonly leaseService = inject(LeaseService);
  private readonly tenantService = inject(TenantService);
  private readonly expenseService = inject(ExpenseService);
  private readonly marketValueService = inject(PropertyMarketValueService);
  private readonly storage = inject(PropertyStorageService);
  private readonly roles = inject(RoleService);
  private readonly title = inject(Title);

  readonly tabs = TABS;
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly property = signal<PropertySummary | null>(null);

  readonly activeTab = signal<TabId>('overview');

  readonly leases = signal<Lease[]>([]);
  readonly leasesLoading = signal(false);
  readonly leaseDocumentLinks = signal<Record<string, string>>({});

  readonly leaseTenants = signal<Record<string, Tenant[]>>({});
  readonly tenantsLoading = signal(false);

  readonly activeLeaseTenants = computed(() =>
    this.activeLease() ? (this.leaseTenants()[this.activeLease()!.id] ?? []) : [],
  );

  readonly propertyExpenses = signal<ExpenseWithCategory[]>([]);
  readonly expensesLoading = signal(false);
  private readonly currentYear = new Date().getFullYear();
  readonly coverPhotoUrl = signal<string | null>(null);

  readonly activeLease = computed(() => this.leases().find((l) => l.status === 'active') ?? null);

  readonly showPropertyForm = signal(false);
  readonly showLeaseForm = signal(false);
  readonly showLeaseTenantForm = signal(false);
  readonly editingLeaseTenants = signal<Lease | null>(null);
  readonly showWizard = signal(false);
  readonly showMarketValueForm = signal(false);
  readonly showImagePreview = signal(false);
  readonly editingLease = signal<Lease | null>(null);
  readonly editingMarketValue = signal<PropertyMarketValue | null>(null);

  readonly marketValues = signal<PropertyMarketValue[]>([]);
  readonly marketValuesLoading = signal(false);

  marketValueSourceLabel(source: PropertyMarketValue['source']): string {
    switch (source) {
      case 'zillow':
        return 'Zillow estimate';
      case 'appraisal':
        return 'Appraisal';
      case 'county_assessor':
        return 'County assessor';
      case 'manual':
        return 'Manual entry';
      default:
        return 'Other source';
    }
  }

  readonly propertyDocs = signal<HouseDocumentWithProperty[]>([]);
  readonly propertyDocsLoading = signal(false);
  readonly showDocumentWizard = signal(false);
  readonly editingPropertyDoc = signal<HouseDocumentWithProperty | null>(null);

  private readonly documentService = inject(DocumentService);
  private readonly notesService = inject(NotesService);
  private readonly inspectionService = inject(InspectionService);
  private readonly statementService = inject(MonthlyStatementService);

  readonly propertyNotes = signal<Note[]>([]);
  readonly statements = signal<MonthlyStatement[]>([]);
  readonly propertyInspections = signal<InspectionWithRollup[]>([]);

  /** Merged, newest-first story from records already loaded for this house. */
  readonly timeline = computed<TimelineEvent[]>(() => {
    const events: TimelineEvent[] = [
      ...this.leases().map((lease) => ({
        icon: 'heroKey',
        title: lease.status === 'active' ? 'Lease started' : 'Earlier lease',
        body: `${moneyWhole(lease.monthly_rent)}/month${lease.end_date ? `, ends ${lease.end_date}` : ''}`,
        date: lease.start_date,
        source: 'From the lease record',
      })),
      ...this.propertyNotes().map((note) => ({
        icon: 'heroPencilSquare',
        title: 'Note',
        body: note.content,
        date: note.created_at.slice(0, 10),
        source: note.created_by_email ? `Note by ${note.created_by_email}` : 'Family note',
      })),
      ...this.propertyDocs().map((doc) => ({
        icon: 'heroDocumentText',
        title: doc.title,
        body: doc.description ?? 'HouseDocument filed for this house.',
        date: doc.created_at.slice(0, 10),
        source: 'From documents',
      })),
      ...this.propertyInspections().map((insp) => ({
        icon: 'heroClipboardDocumentList',
        title: insp.title || 'Inspection',
        body: 'Inspection recorded for this house.',
        date: insp.created_at.slice(0, 10),
        source: 'From inspections',
      })),
    ];
    if (this.canManage()) {
      events.push(
        ...this.statements().map((st) => ({
          icon: 'heroBanknotes',
          title: `${new Date(st.period_start + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} statement`,
          body:
            st.total_income > 0
              ? `${money(st.total_income)} in, ${money(st.total_expenses)} expenses, ${money(st.disbursement)} disbursed.`
              : `No income, ${money(st.total_expenses)} expenses, ${money(st.disbursement)} disbursed.`,
          date: st.period_start,
          source: 'From Momentum Real Estate statement',
        })),
      );
      events.push(
        ...this.propertyExpenses().map((exp) => ({
          icon: 'heroBanknotes',
          title: `Expense: ${exp.description}`,
          body: `${money(exp.amount)} · ${exp.status}`,
          date: exp.date,
          source: 'From expenses',
        })),
      );
    }
    return events.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  });

  readonly canManage = this.roles.canManage;

  visibleTabs() {
    return TABS.filter((t) => !t.managerOnly || this.canManage());
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.ngOnInit();
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id')!;
    const tab = this.route.snapshot.queryParamMap.get('tab') as TabId | null;
    if (tab && TABS.some((t) => t.id === tab)) {
      this.activeTab.set(tab);
    }
    this.loadProperty(id);
    this.loadLeases(id);
    this.loadMarketValues(id);
    this.loadPropertyDocs(id);
    this.notesService.getNotes('property', id).subscribe({
      next: (notes) => this.propertyNotes.set(notes),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
    this.inspectionService.getInspectionsForProperty(id).subscribe({
      next: (inspections) => this.propertyInspections.set(inspections),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
    if (this.canManage()) {
      this.loadExpenses(id);
      this.statementService.getForProperty(id).subscribe({
        next: (statements) => this.statements.set(statements),
        error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
      });
    }
  }

  private loadPropertyDocs(propertyId: string): void {
    this.propertyDocsLoading.set(true);
    this.documentService.getByProperty(propertyId).subscribe({
      next: (docs) => {
        this.propertyDocs.set(docs);
        this.propertyDocsLoading.set(false);
      },
      error: (err) => {
        this.propertyDocsLoading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  onPropertyDocSaved(): void {
    this.showDocumentWizard.set(false);
    const id = this.route.snapshot.paramMap.get('id')!;
    this.loadPropertyDocs(id);
  }

  onPropertyDocEditSaved(): void {
    this.editingPropertyDoc.set(null);
    const id = this.route.snapshot.paramMap.get('id')!;
    this.loadPropertyDocs(id);
  }

  readonly pendingDeleteDoc = signal<HouseDocumentWithProperty | null>(null);

  onDeletePropertyDoc(doc: HouseDocumentWithProperty): void {
    this.pendingDeleteDoc.set(doc);
  }

  confirmDeletePropertyDoc(): void {
    const doc = this.pendingDeleteDoc();
    if (!doc) return;
    this.pendingDeleteDoc.set(null);
    this.documentService.delete(doc.id, doc.storage_path).subscribe({
      next: () => {
        const id = this.route.snapshot.paramMap.get('id')!;
        this.loadPropertyDocs(id);
      },
      error: (err: Error) => alert(err.message ?? 'Failed to delete document.'),
    });
  }

  private loadProperty(id: string): void {
    this.loading.set(true);
    this.propertyService.getProperty(id).subscribe({
      next: (p) => {
        this.property.set(p);
        this.title.setTitle(`${p.address_line1} – DHH`);
        this.loadCoverPhoto(p.cover_photo_url);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  private loadCoverPhoto(path: string | null): void {
    if (!path) {
      this.coverPhotoUrl.set(null);
      return;
    }

    this.storage.getSignedUrl(BUCKETS.propertyPhotos, path).subscribe({
      next: (url) => this.coverPhotoUrl.set(url),
      error: () => this.coverPhotoUrl.set(null),
    });
  }

  private loadLeases(propertyId: string): void {
    this.leasesLoading.set(true);
    this.leaseService.getLeasesForProperty(propertyId).subscribe({
      next: (leases) => {
        this.leases.set(leases);
        this.loadLeaseDocumentLinks(leases);
        this.leasesLoading.set(false);
        this.loadAllLeaseTenants(leases);
      },
      error: (err) => {
        this.leasesLoading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  private loadAllLeaseTenants(leases: Lease[]): void {
    if (leases.length === 0) {
      this.leaseTenants.set({});
      return;
    }
    this.tenantsLoading.set(true);
    this.tenantService.getTenantsForLeases(leases.map((l) => l.id)).subscribe({
      next: (result) => {
        this.leaseTenants.set(result);
        this.tenantsLoading.set(false);
      },
      error: (err) => {
        this.tenantsLoading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  private loadLeaseDocumentLinks(leases: Lease[]): void {
    const leasesWithDocs = leases.filter((lease) => !!lease.document_url);
    if (leasesWithDocs.length === 0) {
      this.leaseDocumentLinks.set({});
      return;
    }
    const links: Record<string, string> = {};
    const toSign = leasesWithDocs.filter((lease) => !/^https?:\/\//i.test(lease.document_url!));
    for (const lease of leasesWithDocs) {
      if (/^https?:\/\//i.test(lease.document_url!)) links[lease.id] = lease.document_url!;
    }
    if (toSign.length === 0) {
      this.leaseDocumentLinks.set(links);
      return;
    }
    this.storage
      .getSignedUrls(
        BUCKETS.leaseDocuments,
        toSign.map((l) => l.document_url!),
      )
      .subscribe({
        next: (urls) => {
          toSign.forEach((lease, i) => (links[lease.id] = urls[i]));
          this.leaseDocumentLinks.set(links);
        },
        error: () => this.leaseDocumentLinks.set(links),
      });
  }

  editProperty(): void {
    this.showPropertyForm.set(true);
  }

  addLease(): void {
    this.editingLease.set(null);
    this.showLeaseForm.set(true);
  }

  editLease(lease: Lease): void {
    this.editingLease.set(lease);
    this.showLeaseForm.set(true);
  }

  closeLeaseForm(): void {
    this.showLeaseForm.set(false);
    this.editingLease.set(null);
  }

  editTenants(lease: Lease): void {
    this.editingLeaseTenants.set(lease);
    this.showLeaseTenantForm.set(true);
  }

  closeLeaseTenantForm(): void {
    this.showLeaseTenantForm.set(false);
    this.editingLeaseTenants.set(null);
  }

  onLeaseTenantChanged(lease: Lease, tenants: Tenant[]): void {
    this.leaseTenants.update((prev) => ({ ...prev, [lease.id]: tenants }));
  }

  openImagePreview(): void {
    if (this.coverPhotoUrl()) {
      this.showImagePreview.set(true);
    }
  }

  closeImagePreview(): void {
    this.showImagePreview.set(false);
  }

  startNewTenancy(): void {
    this.showWizard.set(true);
  }

  onPropertySaved(p: Property): void {
    this.property.set({
      ...p,
      isOccupied: this.property()?.isOccupied ?? false,
      latestMarketValue: this.property()?.latestMarketValue ?? null,
      monthlyRent: this.property()?.monthlyRent ?? null,
    });
    this.loadCoverPhoto(p.cover_photo_url);
    this.showPropertyForm.set(false);
  }

  onLeaseSaved(lease: Lease): void {
    this.leases.update((prev) => {
      const idx = prev.findIndex((item) => item.id === lease.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = lease;
        return updated;
      }

      return [lease, ...prev];
    });
    this.loadLeaseDocumentLinks(this.leases());
    this.closeLeaseForm();
  }

  onWizardSaved(result: { lease: Lease; tenants: Tenant[] }): void {
    this.leases.update((prev) => [result.lease, ...prev]);
    this.leaseTenants.update((prev) => ({ ...prev, [result.lease.id]: result.tenants }));
    this.property.update((p) => (p ? { ...p, isOccupied: true } : p));
    this.showWizard.set(false);
    this.activeTab.set('leases');
  }

  private loadExpenses(propertyId: string): void {
    this.expensesLoading.set(true);
    this.expenseService.getExpensesForProperty(propertyId, this.currentYear).subscribe({
      next: (expenses) => {
        this.propertyExpenses.set(expenses);
        this.expensesLoading.set(false);
      },
      error: (err) => {
        this.expensesLoading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  private loadMarketValues(propertyId: string): void {
    this.marketValuesLoading.set(true);
    this.marketValueService.getForProperty(propertyId).subscribe({
      next: (values) => {
        this.marketValues.set(values);
        this.marketValuesLoading.set(false);
      },
      error: (err) => {
        this.marketValuesLoading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  addMarketValue(): void {
    this.editingMarketValue.set(null);
    this.showMarketValueForm.set(true);
  }

  editMarketValue(mv: PropertyMarketValue): void {
    this.editingMarketValue.set(mv);
    this.showMarketValueForm.set(true);
  }

  onMarketValueSaved(mv: PropertyMarketValue): void {
    const existing = this.marketValues();
    const idx = existing.findIndex((v) => v.id === mv.id);
    if (idx >= 0) {
      const updated = [...existing];
      updated[idx] = mv;
      this.marketValues.set(updated.sort((a, b) => b.value_date.localeCompare(a.value_date)));
    } else {
      this.marketValues.update((prev) =>
        [mv, ...prev].sort((a, b) => b.value_date.localeCompare(a.value_date)),
      );
    }
    // Update the latestMarketValue on the property signal
    const sorted = this.marketValues();
    if (sorted.length > 0) {
      this.property.update((p) => (p ? { ...p, latestMarketValue: sorted[0] } : p));
    }
    this.showMarketValueForm.set(false);
  }
}
