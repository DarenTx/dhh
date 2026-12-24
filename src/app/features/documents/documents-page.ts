import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import {
  DocumentService,
  HouseDocumentWithProperty,
  isDocumentFilePending,
} from '../../core/services/document.service';
import { DocumentStorageService } from '../../core/services/document-storage.service';
import { RoleService } from '../../core/role/role.service';
import { DocumentUploadWizardComponent } from './document-upload-wizard/document-upload-wizard.component';
import { DocumentEditModalComponent } from './document-edit-modal/document-edit-modal.component';
import { openAsyncUrl } from '../../shared/open-external';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/ui/button.component';
import { BadgeComponent } from '../../shared/ui/badge.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';

@Component({
  selector: 'app-documents-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ModalComponent,
    ConfirmDialogComponent,
    LoadErrorComponent,
    DatePipe,
    NgIconComponent,
    DocumentUploadWizardComponent,
    DocumentEditModalComponent,
    ButtonComponent,
    BadgeComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    FormsModule,
  ],
  styles: `
    app-page-header {
      padding: 1.5rem 1.5rem 0;
    }
    .toolbar {
      display: flex;
      gap: 0.75rem;
      padding: 1rem 1.5rem 0;
      flex-wrap: wrap;
      align-items: center;
    }
    /* Input look comes from the global .dhh-input class. */
    .search-input {
      flex: 1;
      min-width: 200px;
      font-size: 0.9375rem;
    }
    .filter-row {
      display: flex;
      gap: 0.5rem;
      padding: 0.75rem 1.5rem 0;
      flex-wrap: wrap;
      align-items: center;
    }
    .property-select {
      font-size: 0.9375rem;
      max-width: 100%;
    }
    .result-count {
      color: var(--slate-500);
      font-size: 0.875rem;
      white-space: nowrap;
    }
    .loading {
      color: var(--slate-500);
      font-size: 0.9375rem;
      padding: 1rem 1.5rem;
    }
    .content {
      padding: 1rem 1.5rem 4rem;
    }
    .table-wrap {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9375rem;
    }
    thead th {
      text-align: left;
      padding: 0.625rem 0.75rem;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--slate-500);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-bottom: 1px solid var(--slate-200);
      white-space: nowrap;
    }
    tbody tr {
      border-bottom: 1px solid var(--slate-75);
      &:last-child {
        border-bottom: none;
      }
      &:hover {
        background: var(--slate-50);
      }
    }
    td {
      padding: 0.75rem;
      color: var(--slate-800);
      vertical-align: middle;
      white-space: nowrap;
    }
    td:first-child {
      white-space: normal;
    }
    .doc-title {
      font-weight: 600;
    }
    .doc-desc {
      font-size: 0.8125rem;
      color: var(--slate-500);
      margin-top: 0.25rem;
    }
    .row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    @media (max-width: 639px) {
      app-page-header {
        padding: 1rem 1rem 0;
      }
      .toolbar {
        padding: 0.75rem 1rem 0;
      }
      .filter-row {
        padding: 0.75rem 1rem 0;
      }
      .content {
        padding: 0.75rem 1rem 4rem;
      }
      .table-wrap {
        overflow-x: visible;
      }
      table,
      tbody {
        display: block;
        width: 100%;
      }
      thead {
        display: none;
      }
      tbody tr {
        display: grid;
        grid-template-columns: 1fr auto;
        border: 1px solid var(--slate-200);
        border-bottom: 1px solid var(--slate-200);
        border-radius: 0.5rem;
        margin-bottom: 0.625rem;
        padding: 0.75rem;
        background: var(--white);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
        &:last-child {
          border-bottom: 1px solid var(--slate-200);
        }
        &:hover {
          background: var(--slate-50);
        }
      }
      td {
        padding: 0;
        white-space: normal;
        vertical-align: top;
      }
      /* Title — full width */
      td:nth-child(1) {
        grid-column: 1 / -1;
        padding-bottom: 0.5rem;
      }
      /* Property badge — left of row 2 */
      td:nth-child(2) {
        grid-column: 1;
        align-self: center;
        padding-bottom: 0;
      }
      /* Date — right of row 2 */
      td:nth-child(3) {
        grid-column: 2;
        font-size: 0.8125rem;
        color: var(--slate-500);
        text-align: right;
        align-self: center;
        white-space: nowrap;
        padding-bottom: 0;
      }
      /* Actions — full width with top divider */
      td:nth-child(4) {
        grid-column: 1 / -1;
        padding-top: 0.625rem;
        margin-top: 0.5rem;
        border-top: 1px solid var(--slate-75);
      }
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="documents" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <app-page-header title="Documents">
      @if (canManage()) {
        <button app-button variant="primary" (click)="showWizard.set(true)">
          <ng-icon name="heroPlus" size="16" />
          Add document
        </button>
      }
    </app-page-header>

    <div class="toolbar">
      <input
        class="search-input dhh-input"
        type="search"
        placeholder="Search by title, description, or house…"
        [(ngModel)]="searchQuery"
        aria-label="Search documents"
      />
      @if (searchQuery() || scope() !== 'all') {
        <button app-button variant="ghost" size="sm" (click)="clearFilters()">
          <ng-icon name="heroXMark" size="16" />
          Clear
        </button>
        <span class="result-count"> {{ filtered().length }} of {{ documents().length }} </span>
      }
    </div>

    <div class="filter-row">
      <button app-button variant="chip" [active]="scope() === 'all'" (click)="scope.set('all')">
        All {{ documents().length }}
      </button>
      <button app-button variant="chip" [active]="scope() === 'llc'" (click)="scope.set('llc')">
        LLC-wide {{ llcCount() }}
      </button>
      <select
        class="property-select dhh-input"
        aria-label="Filter by house"
        [ngModel]="scope()"
        (ngModelChange)="scope.set($event)"
      >
        <option value="all">All houses</option>
        <option value="llc">LLC-wide</option>
        @for (option of propertyOptions(); track option.id) {
          <option [value]="option.id">{{ option.address }} ({{ option.count }})</option>
        }
      </select>
    </div>

    @if (loading()) {
      <p class="loading">Loading…</p>
    } @else if (documents().length === 0) {
      <app-empty-state message="No documents uploaded yet." />
    } @else if (filtered().length === 0) {
      <app-empty-state
        [message]="
          searchQuery()
            ? 'No documents match “' + searchQuery() + '”.'
            : 'No documents match that filter.'
        "
      />
    } @else {
      <div class="content">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Property</th>
                <th>Uploaded</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (doc of filtered(); track doc.id) {
                <tr>
                  <td>
                    <div class="doc-title">
                      {{ doc.title }}
                      @if (isFilePending(doc)) {
                        <app-badge variant="warn">File pending</app-badge>
                      }
                    </div>
                    @if (doc.description) {
                      <div class="doc-desc">{{ doc.description }}</div>
                    }
                  </td>
                  <td>
                    @if (doc.property) {
                      <app-badge variant="info">{{ doc.property.address_line1 }}</app-badge>
                    } @else {
                      <app-badge variant="success">LLC</app-badge>
                    }
                  </td>
                  <td>{{ doc.created_at | date: 'MMM d, y' }}</td>
                  <td>
                    <div class="row-actions">
                      <button
                        app-button
                        variant="ghost"
                        size="sm"
                        title="View"
                        (click)="onView(doc)"
                      >
                        <ng-icon name="heroEye" size="16" />
                        View
                      </button>
                      <button
                        app-button
                        variant="ghost"
                        size="sm"
                        title="Download"
                        (click)="onDownload(doc)"
                      >
                        <ng-icon name="heroArrowDownTray" size="16" />
                        Download
                      </button>
                      @if (canManage() && isFilePending(doc)) {
                        <button
                          app-button
                          variant="primary"
                          size="sm"
                          title="Attach the missing file to this record"
                          [disabled]="attachingId() !== null"
                          (click)="onAttachFile(doc)"
                        >
                          <ng-icon name="heroPaperClip" size="16" />
                          {{ attachingId() === doc.id ? 'Attaching…' : 'Attach file' }}
                        </button>
                      }
                      @if (canManage()) {
                        <button
                          app-button
                          variant="secondary"
                          size="sm"
                          title="Edit"
                          (click)="editingDocument.set(doc)"
                        >
                          <ng-icon name="heroPencil" size="16" />
                          Edit
                        </button>
                        <button
                          app-button
                          variant="danger-ghost"
                          size="sm"
                          title="Delete"
                          (click)="onDelete(doc)"
                        >
                          <ng-icon name="heroTrash" size="16" />
                          Delete
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    <input
      #attachInput
      type="file"
      hidden
      accept="application/pdf,image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif"
      (change)="onAttachFileSelected($event)"
    />

    @if (showWizard()) {
      <app-modal label="Upload document" maxWidth="600px" (closed)="showWizard.set(false)">
        <app-document-upload-wizard (saved)="onWizardSaved()" (cancelled)="showWizard.set(false)" />
      </app-modal>
    }

    @if (pendingDelete()) {
      <app-confirm-dialog
        title="Delete document?"
        (confirmed)="confirmDelete()"
        (cancelled)="pendingDelete.set(null)"
      >
        Delete "{{ pendingDelete()!.title }}"? This action cannot be undone.
      </app-confirm-dialog>
    }

    @if (editingDocument()) {
      <app-modal label="Edit document" maxWidth="600px" (closed)="editingDocument.set(null)">
        <app-document-edit-modal
          [document]="editingDocument()!"
          (saved)="onEditSaved()"
          (cancelled)="editingDocument.set(null)"
        />
      </app-modal>
    }
  `,
})
export class DocumentsPage implements OnInit {
  private readonly documentService = inject(DocumentService);
  private readonly storageService = inject(DocumentStorageService);
  private readonly roles = inject(RoleService);
  private readonly titleService = inject(Title);

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly documents = signal<HouseDocumentWithProperty[]>([]);
  readonly showWizard = signal(false);
  readonly editingDocument = signal<HouseDocumentWithProperty | null>(null);

  readonly canManage = this.roles.canManage;
  readonly searchQuery = signal('');
  /** 'all', 'llc', or a property id. */
  readonly scope = signal<string>('all');

  readonly llcCount = computed(() => this.documents().filter((d) => !d.property).length);

  readonly propertyOptions = computed(() => {
    const byId = new Map<string, { id: string; address: string; count: number }>();
    for (const doc of this.documents()) {
      if (!doc.property) continue;
      const existing = byId.get(doc.property.id);
      if (existing) existing.count++;
      else
        byId.set(doc.property.id, {
          id: doc.property.id,
          address: doc.property.address_line1,
          count: 1,
        });
    }
    return [...byId.values()].sort((a, b) => a.address.localeCompare(b.address));
  });

  readonly filtered = computed(() => {
    const scope = this.scope();
    const terms = this.searchQuery().toLowerCase().trim().split(/\s+/).filter(Boolean);
    return this.documents().filter((doc) => {
      if (scope === 'llc' && doc.property) return false;
      if (scope !== 'all' && scope !== 'llc' && doc.property?.id !== scope) return false;
      if (terms.length === 0) return true;
      const haystack = [doc.title, doc.description ?? '', doc.property?.address_line1 ?? 'LLC']
        .join(' ')
        .toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  });

  clearFilters(): void {
    this.searchQuery.set('');
    this.scope.set('all');
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.loadDocuments();
  }

  ngOnInit(): void {
    this.titleService.setTitle('Documents — DHH');
    this.loadDocuments();
  }

  private loadDocuments(): void {
    this.loading.set(true);
    this.documentService.getAll().subscribe({
      next: (docs) => {
        this.documents.set(docs);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  onWizardSaved(): void {
    this.showWizard.set(false);
    this.loadDocuments();
  }

  onEditSaved(): void {
    this.editingDocument.set(null);
    this.loadDocuments();
  }

  readonly attachingId = signal<string | null>(null);
  private attachTarget: HouseDocumentWithProperty | null = null;
  private readonly attachInput = viewChild<ElementRef<HTMLInputElement>>('attachInput');

  isFilePending(doc: HouseDocumentWithProperty): boolean {
    return isDocumentFilePending(doc);
  }

  onAttachFile(doc: HouseDocumentWithProperty): void {
    this.attachTarget = doc;
    this.attachInput()?.nativeElement.click();
  }

  onAttachFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const doc = this.attachTarget;
    input.value = '';
    this.attachTarget = null;
    if (!file || !doc) return;
    this.attachingId.set(doc.id);
    this.documentService.completeUpload(doc.id, file).subscribe({
      next: () => {
        this.attachingId.set(null);
        this.loadDocuments();
      },
      error: (err: Error) => {
        this.attachingId.set(null);
        alert(err.message ?? 'Failed to attach the file.');
      },
    });
  }

  readonly pendingDelete = signal<HouseDocumentWithProperty | null>(null);

  onDelete(doc: HouseDocumentWithProperty): void {
    this.pendingDelete.set(doc);
  }

  confirmDelete(): void {
    const doc = this.pendingDelete();
    if (!doc) return;
    this.pendingDelete.set(null);
    this.documentService.delete(doc.id, doc.storage_path).subscribe({
      next: () => this.loadDocuments(),
      error: (err: Error) => alert(err.message ?? 'Failed to delete document.'),
    });
  }

  onView(doc: HouseDocumentWithProperty): void {
    openAsyncUrl(this.storageService.getSignedUrl(doc.storage_path), () =>
      alert('Could not open document. Please try again.'),
    );
  }

  onDownload(doc: HouseDocumentWithProperty): void {
    openAsyncUrl(this.storageService.getSignedUrl(doc.storage_path), () =>
      alert('Could not generate download link. Please try again.'),
    );
  }
}
