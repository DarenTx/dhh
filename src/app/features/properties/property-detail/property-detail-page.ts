import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { CurrencyPipe, DatePipe, DecimalPipe, TitleCasePipe } from '@angular/common';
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
import { expenseTitle, money, moneyWhole, todayIso } from '../../../shared/format';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { PropertyExpensesTabComponent } from './property-expenses-tab.component';
import { PropertyMarketValuesTabComponent } from './property-market-values-tab.component';
import { PropertyDocumentsTabComponent } from './property-documents-tab.component';
import { LeaseCardComponent } from './lease-card.component';
import { VacancyCardComponent } from '../../../shared/components/vacancy-card/vacancy-card.component';
import { computeVacancy } from '../../../shared/vacancy';
import { BadgeComponent } from '../../../shared/ui/badge.component';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { CardComponent } from '../../../shared/ui/card.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';

export interface TimelineEvent {
  icon: string;
  title: string;
  body: string;
  date: string;
  source: string;
}

type SectionId = 'story' | 'leases' | 'money' | 'notes' | 'documents' | 'inspections' | 'facts';

const SECTIONS: { id: SectionId; label: string; icon: string; managerOnly?: boolean }[] = [
  { id: 'story', label: "What's happened", icon: 'heroClock' },
  { id: 'leases', label: 'Renters & leases', icon: 'heroKey' },
  { id: 'money', label: 'Money', icon: 'heroBanknotes', managerOnly: true },
  { id: 'notes', label: 'Notes', icon: 'heroPencilSquare' },
  { id: 'documents', label: 'Documents', icon: 'heroDocumentText', managerOnly: true },
  { id: 'inspections', label: 'Inspections', icon: 'heroClipboardDocumentList' },
  { id: 'facts', label: 'House facts & value', icon: 'heroHome' },
];

/** Old tab ids (bookmarks/links) map onto the one-page sections. */
const TAB_TO_SECTION: Record<string, SectionId> = {
  overview: 'story',
  leases: 'leases',
  expenses: 'money',
  documents: 'documents',
  notes: 'notes',
  'market-values': 'facts',
  inspections: 'inspections',
};

/**
 * One house, one scrolling page (redesigned 2026-12-22): at-a-glance
 * facts, then plain-language sections reached by the chip bar. Replaces
 * the old story-on-top + database-tabs-below split, which hid a past
 * house's history behind tabs nobody opened.
 */
@Component({
  selector: 'app-property-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    LeaseCardComponent,
    VacancyCardComponent,
    PropertyDocumentsTabComponent,
    PropertyMarketValuesTabComponent,
    PropertyExpensesTabComponent,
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
    :host {
      display: block;
      padding-bottom: 4rem;
    }
    .breadcrumb {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 1rem 1.5rem 0;
      font-size: 0.875rem;
      color: var(--slate-500);
    }
    .header {
      padding: 0.75rem 1.5rem 0;
      display: flex;
      gap: 1rem;
      align-items: flex-start;
      flex-wrap: wrap;
    }
    .header-photo,
    .header-photo-placeholder {
      width: 200px;
      height: 148px;
      border-radius: 0.875rem;
      border: 1px solid var(--slate-200);
      flex-shrink: 0;
    }
    .header-photo {
      object-fit: cover;
      background: var(--slate-100);
      display: block;
    }
    .header-photo-button {
      padding: 0;
      border: none;
      background: none;
      cursor: zoom-in;
      border-radius: 0.875rem;
      flex-shrink: 0;
    }
    .header-photo-placeholder {
      background: linear-gradient(135deg, var(--slate-50), var(--slate-100));
      color: var(--slate-600);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .header-copy {
      min-width: 0;
      flex: 1;
    }
    h1 {
      margin: 0;
      font-size: 1.625rem;
      font-weight: 750;
      color: var(--ink);
    }
    .sub {
      margin: 0.125rem 0 0;
      color: var(--muted);
    }
    .header-actions {
      margin-top: 0.625rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .glance {
      padding: 1rem 1.5rem 0;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 0.75rem;
    }
    @media (max-width: 900px) {
      .facts {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    .fact {
      background: var(--sand-100);
      border-radius: 14px;
      padding: 0.8125rem;
      min-width: 0;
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
      overflow-wrap: anywhere;
    }
    .fact .meta {
      font-size: 0.8125rem;
      color: var(--muted);
      margin-top: 0.125rem;
    }
    .chip-bar {
      display: flex;
      gap: 0.5rem;
      padding: 1rem 1.5rem 0.25rem;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .chip-bar::-webkit-scrollbar {
      display: none;
    }
    section.block {
      padding: 1.25rem 1.5rem 0;
      scroll-margin-top: 0.5rem;
    }
    section.block > h2 {
      font-family: inherit;
      font-size: 1.3125rem;
      margin: 0 0 0.25rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .section-sub {
      color: var(--muted);
      margin: 0 0 0.75rem;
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
    .statement-rows {
      display: flex;
      flex-direction: column;
    }
    .statement-row {
      display: grid;
      grid-template-columns: 6.5rem 1fr auto;
      gap: 0.75rem;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--line);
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
    .expense-row {
      display: grid;
      grid-template-columns: 6.5rem 1fr auto;
      gap: 0.75rem;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--line);
      align-items: baseline;
      text-decoration: none;
      color: inherit;
    }
    .expense-row:last-child {
      border-bottom: none;
    }
    .muted {
      color: var(--muted);
    }
    .loading {
      color: var(--slate-500);
    }
    .action-row {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
      flex-wrap: wrap;
    }
    h3.subhead {
      margin: 1.25rem 0 0.5rem;
      font-size: 1.0625rem;
    }
    .profile-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 0.75rem 1.5rem;
    }
    .profile-grid .label {
      font-size: 0.8125rem;
      color: var(--muted);
      margin: 0;
    }
    .profile-grid .value {
      font-size: 1rem;
      font-weight: 600;
      margin: 0.125rem 0 0;
      color: var(--ink);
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
      font-weight: 600;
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
    @media (max-width: 560px) {
      .header {
        flex-direction: column;
      }
      .header-photo,
      .header-photo-placeholder {
        width: 100%;
        height: auto;
        aspect-ratio: 16 / 9;
      }
      .header-photo-button {
        width: 100%;
      }
      .statement-row,
      .expense-row {
        grid-template-columns: 5.5rem 1fr auto;
      }
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="this house" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <nav class="breadcrumb">
      <a app-button variant="link" size="sm" routerLink="/properties">Houses</a>
      <span>/</span>
      <span>{{ property()?.address_line1 ?? 'Loading…' }}</span>
    </nav>

    @if (loading()) {
      <p style="padding: 2rem 1.5rem" class="loading">Loading…</p>
    } @else if (!property()) {
      <p style="padding: 2rem 1.5rem; color: var(--danger)">House not found.</p>
    } @else {
      <div class="header">
        @if (coverPhotoUrl()) {
          <button
            type="button"
            class="header-photo-button"
            (click)="openImagePreview()"
            [attr.aria-label]="'Open larger image for ' + property()!.address_line1"
          >
            <img class="header-photo" [src]="coverPhotoUrl()!" [alt]="property()!.address_line1" />
          </button>
        } @else {
          <div class="header-photo-placeholder">
            <ng-icon name="heroBuildingOffice2" size="40" />
          </div>
        }
        <div class="header-copy">
          <h1>{{ property()!.address_line1 }}</h1>
          <p class="sub">{{ property()!.city }}, {{ property()!.state }} {{ property()!.zip }}</p>
          <div class="header-actions">
            @if (isPastHouse()) {
              <app-badge variant="neutral">Past house · sold/inactive</app-badge>
            } @else if (property()!.isOccupied) {
              <app-badge variant="rented">Rented</app-badge>
            } @else {
              <app-badge variant="vacant">Vacant</app-badge>
            }
            @if (canManage()) {
              <button app-button variant="primary" size="sm" (click)="editProperty()">
                <ng-icon name="heroPencilSquare" size="15" />
                Edit house
              </button>
            }
          </div>
          @if (isPastHouse()) {
            <p class="sub" style="margin-top:0.5rem">
              No longer owned — everything below is its history, kept for the record.
            </p>
          }
        </div>
      </div>

      @if (vacancy()) {
        <div style="padding: 1rem 1.5rem 0">
          <app-vacancy-card [vacancy]="vacancy()!" [canManage]="canManage()" />
        </div>
      }

      <div class="glance">
        <app-card>
          <div class="facts">
            <div class="fact">
              <div class="label">{{ isPastHouse() ? 'Last rent' : 'Rent' }}</div>
              <div class="value">
                @if (displayRent()) {
                  {{ displayRent() | currency: 'USD' : 'symbol' : '1.0-0' }}/mo
                } @else {
                  —
                }
              </div>
            </div>
            <div class="fact">
              <div class="label">{{ isPastHouse() ? 'Lease' : 'Lease ends' }}</div>
              <div class="value" style="font-size:1rem">
                @if (activeLease()?.end_date) {
                  {{ activeLease()!.end_date | date: 'mediumDate' }}
                } @else if (isPastHouse()) {
                  Ended
                } @else if (activeLease()) {
                  No end date
                } @else {
                  —
                }
              </div>
            </div>
            <div class="fact">
              <div class="label">Renters</div>
              <div class="value" style="font-size:1rem">
                @if (displayTenants().length > 0) {
                  @for (t of displayTenants(); track t.id) {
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
                @if (property()!.latestMarketValue) {
                  {{
                    property()!.latestMarketValue!.market_value
                      | currency: 'USD' : 'symbol' : '1.0-0'
                  }}
                } @else {
                  —
                }
              </div>
              @if (property()!.latestMarketValue) {
                <div class="meta">
                  {{ marketValueSourceLabel(property()!.latestMarketValue!.source) }},
                  {{ property()!.latestMarketValue!.value_date | date: 'mediumDate' }}
                </div>
              }
            </div>
          </div>
        </app-card>
      </div>

      <nav class="chip-bar" aria-label="House sections">
        @for (section of visibleSections(); track section.id) {
          <button app-button variant="chip" (click)="scrollToSection(section.id)">
            <ng-icon [name]="section.icon" size="15" />
            {{ section.label }}
          </button>
        }
      </nav>

      <section class="block" id="section-story">
        <h2><ng-icon name="heroClock" size="20" /> What's happened here</h2>
        <p class="section-sub">Leases, notes, documents, money and inspections, newest first.</p>
        <app-card>
          @if (timeline().length === 0) {
            <app-empty-state
              message="Nothing on record yet. As leases, notes, documents, expenses and inspections are filed, they will appear here."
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

      <section class="block" id="section-leases">
        <h2><ng-icon name="heroKey" size="20" /> Renters &amp; leases</h2>
        @if (canManage() && !isPastHouse()) {
          <div class="action-row">
            <button app-button variant="secondary" (click)="addLease()">
              <ng-icon name="heroPlus" size="16" />
              Add lease
            </button>
            @if (!activeLease()) {
              <button app-button variant="primary" (click)="startNewTenancy()">
                <ng-icon name="heroPlus" size="16" />
                Start new tenancy
              </button>
            }
          </div>
        }
        @if (leasesLoading() || tenantsLoading()) {
          <app-card><p class="loading" style="margin:0">Loading leases…</p></app-card>
        } @else if (leases().length === 0) {
          <app-empty-state message="No leases on record for this house." />
        } @else {
          @if (activeLease()) {
            <h3 class="subhead">Current lease</h3>
            <app-lease-card
              [lease]="activeLease()!"
              [tenants]="activeLeaseTenants()"
              [documentLink]="leaseDocumentLinks()[activeLease()!.id] ?? null"
              [canManage]="canManage()"
              (editLease)="editLease($event)"
              (editTenants)="editTenants($event)"
            />
          } @else if (!isPastHouse()) {
            <app-card>
              <p style="margin:0" class="muted">No one is renting this house right now.</p>
            </app-card>
          }
          @if (pastLeases().length > 0) {
            <h3 class="subhead">Earlier leases</h3>
            @for (lease of pastLeases(); track lease.id) {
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
      </section>

      @if (canManage()) {
        <section class="block" id="section-money">
          <h2><ng-icon name="heroBanknotes" size="20" /> Money</h2>
          <p class="section-sub">What Momentum collected and paid out, and what we've spent.</p>

          <h3 class="subhead" style="margin-top:0">Payment history</h3>
          <app-card>
            @if (statements().length === 0) {
              <app-empty-state message="No Momentum statements on record for this house." />
            } @else {
              <p class="muted" style="margin:0 0 0.75rem">
                From Momentum Real Estate monthly statements. Paid out to us so far:
                <strong>{{ statementsTotal() | currency: 'USD' }}</strong>.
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
            }
          </app-card>

          <h3 class="subhead">Expenses we've paid</h3>
          <app-property-expenses-tab
            [propertyId]="property()!.id"
            [expenses]="propertyExpenses()"
            [loading]="expensesLoading()"
          />
          @if (propertyExpenses().length > 0) {
            <app-card style="margin-top:0.75rem">
              <div>
                @for (exp of propertyExpenses(); track exp.id) {
                  <a class="expense-row" [routerLink]="['/expenses', exp.id]">
                    <span>{{ exp.date | date: 'MMM d, yyyy' }}</span>
                    <span>
                      {{ expenseTitle(exp) }}
                      <span class="muted">
                        · {{ exp.irs_expense_categories?.name ?? 'Other' }} · {{ exp.status }}
                      </span>
                    </span>
                    <strong>{{ exp.amount | currency: 'USD' }}</strong>
                  </a>
                }
              </div>
              <p class="muted" style="margin:0.75rem 0 0">
                Total spent on this house: <strong>{{ expensesTotal() | currency: 'USD' }}</strong>
              </p>
            </app-card>
          }
        </section>
      }

      <section class="block" id="section-notes">
        <h2><ng-icon name="heroPencilSquare" size="20" /> Notes</h2>
        <p class="section-sub">
          Family notes about this house, including ones filed from Telegram.
        </p>
        <app-notes-section entityType="property" [entityId]="property()!.id" />
      </section>

      @if (canManage()) {
        <section class="block" id="section-documents">
          <h2><ng-icon name="heroDocumentText" size="20" /> Documents</h2>
          <p class="section-sub">Leases, notices, insurance and other papers for this house.</p>
          <app-property-documents-tab
            [documents]="propertyDocs()"
            [loading]="propertyDocsLoading()"
            [canManage]="canManage()"
            (add)="showDocumentWizard.set(true)"
            (edit)="editingPropertyDoc.set($event)"
            (delete)="onDeletePropertyDoc($event)"
          />
        </section>
      }

      <section class="block" id="section-inspections">
        <h2><ng-icon name="heroClipboardDocumentList" size="20" /> Inspections</h2>
        <app-inspections-tab
          [propertyId]="property()!.id"
          [bedrooms]="property()!.bedrooms"
          [bathrooms]="property()!.bathrooms"
          [leases]="leases()"
        />
      </section>

      <section class="block" id="section-facts">
        <h2><ng-icon name="heroHome" size="20" /> House facts &amp; value</h2>
        <app-card>
          <div class="profile-grid">
            <div>
              <p class="label">Bedrooms</p>
              <p class="value">{{ property()!.bedrooms ?? '—' }}</p>
            </div>
            <div>
              <p class="label">Bathrooms</p>
              <p class="value">{{ property()!.bathrooms ?? '—' }}</p>
            </div>
            <div>
              <p class="label">Size</p>
              <p class="value">
                @if (property()!.square_footage) {
                  {{ property()!.square_footage | number }} sq ft
                } @else {
                  —
                }
              </p>
            </div>
            <div>
              <p class="label">Year built</p>
              <p class="value">{{ property()!.year_built ?? '—' }}</p>
            </div>
            <div>
              <p class="label">Address</p>
              <p class="value" style="font-size:0.9375rem">
                {{ property()!.address_line1 }}, {{ property()!.city }}, {{ property()!.state }}
                {{ property()!.zip }}
              </p>
            </div>
            <div>
              <p class="label">Status</p>
              <p class="value" style="font-size:0.9375rem">
                @if (isPastHouse()) {
                  Past house · sold/inactive
                } @else if (property()!.isOccupied) {
                  Rented
                } @else {
                  Vacant
                }
              </p>
            </div>
          </div>
        </app-card>

        <h3 class="subhead">Value estimates over time</h3>
        <app-property-market-values-tab
          [values]="marketValues()"
          [loading]="marketValuesLoading()"
          [canManage]="canManage()"
          (add)="addMarketValue()"
          (edit)="editMarketValue($event)"
        />
      </section>
    }

    @if (showPropertyForm()) {
      <app-modal label="Edit house" maxWidth="560px" (closed)="showPropertyForm.set(false)">
        <h2>Edit house</h2>
        <app-property-form
          [property]="property()"
          (saved)="onPropertySaved($event)"
          (cancelled)="showPropertyForm.set(false)"
        />
      </app-modal>
    }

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

    @if (showWizard()) {
      <app-modal label="Start new tenancy" maxWidth="560px" (closed)="showWizard.set(false)">
        <h2>Start new tenancy</h2>
        <app-new-tenancy-wizard
          [propertyId]="property()!.id"
          (saved)="onWizardSaved($event)"
          (cancelled)="showWizard.set(false)"
        />
      </app-modal>
    }

    @if (showMarketValueForm()) {
      <app-modal label="Market value" maxWidth="560px" (closed)="showMarketValueForm.set(false)">
        <h2>{{ editingMarketValue() ? 'Edit value estimate' : 'Add value estimate' }}</h2>
        <app-market-value-form
          [propertyId]="property()!.id"
          [marketValue]="editingMarketValue()"
          (saved)="onMarketValueSaved($event)"
          (cancelled)="showMarketValueForm.set(false)"
        />
      </app-modal>
    }

    @if (showDocumentWizard()) {
      <app-modal label="Upload document" maxWidth="560px" (closed)="showDocumentWizard.set(false)">
        <app-document-upload-wizard
          (saved)="onPropertyDocSaved()"
          (cancelled)="showDocumentWizard.set(false)"
        />
      </app-modal>
    }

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

  readonly sections = SECTIONS;
  readonly expenseTitle = expenseTitle;
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly property = signal<PropertySummary | null>(null);

  private initialSection: SectionId | null = null;

  readonly leases = signal<Lease[]>([]);
  /** Including soft-deleted rows; dates the vacancy after an eviction. */
  readonly leaseHistory = signal<Lease[]>([]);
  readonly leaseHistoryLoaded = signal(false);
  readonly leasesLoading = signal(false);
  readonly leaseDocumentLinks = signal<Record<string, string>>({});

  readonly leaseTenants = signal<Record<string, Tenant[]>>({});
  readonly tenantsLoading = signal(false);

  readonly activeLeaseTenants = computed(() =>
    this.activeLease() ? (this.leaseTenants()[this.activeLease()!.id] ?? []) : [],
  );

  readonly propertyExpenses = signal<ExpenseWithCategory[]>([]);
  readonly expensesLoading = signal(false);
  readonly coverPhotoUrl = signal<string | null>(null);

  readonly activeLease = computed(
    () => this.leases().find((l) => l.status === 'active' && l.is_active) ?? null,
  );
  readonly pastLeases = computed(() =>
    this.leases().filter((l) => !(l.status === 'active' && l.is_active)),
  );
  readonly isPastHouse = computed(() => this.property() !== null && !this.property()!.is_active);
  /** Rent shown at a glance: current rent, or last rent for a past house. */
  readonly displayRent = computed(
    () => this.property()?.monthlyRent ?? this.leases()[0]?.monthly_rent ?? null,
  );
  readonly displayTenants = computed(() => {
    const lease = this.activeLease() ?? this.leases()[0];
    return lease ? (this.leaseTenants()[lease.id] ?? []) : [];
  });

  /** Vacancy cost when no lease covers today; null when rented. */
  readonly vacancy = computed(() => {
    const property = this.property();
    // A past house is not "vacant" — no vacancy cost accrues after a sale.
    if (!property || !property.is_active || !this.leaseHistoryLoaded()) return null;
    return computeVacancy(
      property.id,
      this.leaseHistory(),
      this.propertyExpenses().map((e) => ({
        ...e,
        categoryName: e.irs_expense_categories?.name ?? null,
      })),
      this.statements(),
      todayIso(),
    );
  });

  readonly expensesTotal = computed(() =>
    this.propertyExpenses()
      .filter((e) => e.status !== 'rejected')
      .reduce((sum, e) => sum + Number(e.amount), 0),
  );
  readonly statementsTotal = computed(() =>
    this.statements().reduce((sum, st) => sum + Number(st.disbursement), 0),
  );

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
        title: lease.status === 'active' && lease.is_active ? 'Lease started' : 'Earlier lease',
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
        body: doc.description ?? 'Document filed for this house.',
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
          title: `Expense: ${expenseTitle(exp)}`,
          body: `${money(exp.amount)} · ${exp.status}`,
          date: exp.date,
          source: 'From expenses',
        })),
      );
    }
    return events.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  });

  readonly canManage = this.roles.canManage;

  visibleSections() {
    return SECTIONS.filter((s) => !s.managerOnly || this.canManage());
  }

  scrollToSection(id: SectionId): void {
    document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: 'smooth' });
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.ngOnInit();
  }

  private managerDataLoaded = false;

  constructor() {
    // Session/role can resolve after ngOnInit; manager-only records
    // (documents, expenses, statements) must still load once it does.
    effect(() => {
      if (this.canManage() && !this.managerDataLoaded) {
        const id = this.route.snapshot.paramMap.get('id');
        if (id) {
          this.managerDataLoaded = true;
          this.loadPropertyDocs(id);
          this.loadExpenses(id);
          this.statementService.getForProperty(id).subscribe({
            next: (statements) => this.statements.set(statements),
            error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
          });
        }
      }
    });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id')!;
    // Old ?tab= links land on the matching section of the one-page layout.
    const tab = this.route.snapshot.queryParamMap.get('tab');
    const section = tab ? TAB_TO_SECTION[tab] : undefined;
    if (section) this.initialSection = section;
    this.loadProperty(id);
    this.loadLeases(id);
    this.loadMarketValues(id);
    this.notesService.getNotes('property', id).subscribe({
      next: (notes) => this.propertyNotes.set(notes),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
    this.inspectionService.getInspectionsForProperty(id).subscribe({
      next: (inspections) => this.propertyInspections.set(inspections),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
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
    if (this.canManage()) this.loadPropertyDocs(id);
  }

  onPropertyDocEditSaved(): void {
    this.editingPropertyDoc.set(null);
    const id = this.route.snapshot.paramMap.get('id')!;
    if (this.canManage()) this.loadPropertyDocs(id);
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
        if (this.canManage()) this.loadPropertyDocs(id);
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
    // Full history, including inactive/soft-deleted leases: a past house's
    // only lease is inactive, and filtering it out made the house look
    // empty. Current vs earlier is a display distinction, not a query one.
    this.leasesLoading.set(true);
    this.leaseService.getLeaseHistoryForProperty(propertyId).subscribe({
      next: (history) => {
        this.leaseHistory.set(history);
        this.leaseHistoryLoaded.set(true);
        this.leases.set(history);
        this.loadLeaseDocumentLinks(history);
        this.leasesLoading.set(false);
        this.loadAllLeaseTenants(history);
        if (this.initialSection) {
          const section = this.initialSection;
          this.initialSection = null;
          setTimeout(() => this.scrollToSection(section), 300);
        }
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
    this.scrollToSection('leases');
  }

  private loadExpenses(propertyId: string): void {
    this.expensesLoading.set(true);
    this.expenseService.getAllExpensesForProperty(propertyId).subscribe({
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
