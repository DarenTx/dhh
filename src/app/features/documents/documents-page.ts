import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { DocumentService, HouseDocumentWithProperty } from '../../core/services/document.service';
import { DocumentStorageService } from '../../core/services/document-storage.service';
import { RoleService } from '../../core/role/role.service';
import { DocumentUploadWizardComponent } from './document-upload-wizard/document-upload-wizard.component';
import { DocumentEditModalComponent } from './document-edit-modal/document-edit-modal.component';
import { openAsyncUrl } from '../../shared/open-external';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';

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
  ],
  styles: `
    .page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1.5rem 1.5rem 0;
    }
    h1 {
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--slate-800);
      margin: 0;
    }
    .btn-add {
      display: inline-flex;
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
    .loading {
      color: var(--slate-500);
      font-size: 0.9375rem;
      padding: 1rem 1.5rem;
    }
    .empty-state {
      text-align: center;
      color: var(--slate-600);
      padding: 3rem 1.5rem;
      font-size: 0.9375rem;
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
    .property-badge {
      display: inline-block;
      padding: 0.125rem 0.5rem;
      border-radius: 9999px;
      font-size: 0.8125rem;
      font-weight: 500;
      background: var(--blue-100);
      color: var(--blue-700);
    }
    .property-llc {
      background: var(--green-soft);
      color: var(--green-800);
    }
    .row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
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
    .btn-icon-danger {
      color: var(--danger);
      border-color: var(--danger-bg-soft);
      &:hover {
        background: var(--danger-soft);
      }
    }
    .btn-icon-primary {
      color: var(--blue-700);
      border-color: var(--blue-200);
      &:hover {
        background: var(--blue-100);
      }
    }

    @media (max-width: 639px) {
      .page-header {
        padding: 1rem 1rem 0;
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
    <div class="page-header">
      <h1>Documents</h1>
      @if (canManage()) {
        <button class="btn-add" (click)="showWizard.set(true)">
          <ng-icon name="heroPlus" size="16" />
          Add HouseDocument
        </button>
      }
    </div>

    @if (loading()) {
      <p class="loading">Loading…</p>
    } @else if (documents().length === 0) {
      <p class="empty-state">No documents uploaded yet.</p>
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
              @for (doc of documents(); track doc.id) {
                <tr>
                  <td>
                    <div class="doc-title">{{ doc.title }}</div>
                    @if (doc.description) {
                      <div class="doc-desc">{{ doc.description }}</div>
                    }
                  </td>
                  <td>
                    @if (doc.property) {
                      <span class="property-badge">{{ doc.property.address_line1 }}</span>
                    } @else {
                      <span class="property-badge property-llc">LLC</span>
                    }
                  </td>
                  <td>{{ doc.created_at | date: 'MMM d, y' }}</td>
                  <td>
                    <div class="row-actions">
                      <button class="btn-icon btn-icon-primary" title="View" (click)="onView(doc)">
                        <ng-icon name="heroEye" size="16" />
                        View
                      </button>
                      <button
                        class="btn-icon btn-icon-primary"
                        title="Download"
                        (click)="onDownload(doc)"
                      >
                        <ng-icon name="heroArrowDownTray" size="16" />
                        Download
                      </button>
                      @if (canManage()) {
                        <button class="btn-icon" title="Edit" (click)="editingDocument.set(doc)">
                          <ng-icon name="heroPencil" size="16" />
                          Edit
                        </button>
                        <button
                          class="btn-icon btn-icon-danger"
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
