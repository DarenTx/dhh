import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NgIconComponent } from '@ng-icons/core';
import { HouseDocumentWithProperty } from '../../../core/services/document.service';
import { PROPERTY_TAB_STYLES } from './tab-styles';

/** Documents tab for one house. */
@Component({
  selector: 'app-property-documents-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NgIconComponent],
  styles: [PROPERTY_TAB_STYLES],
  template: `
    @if (canManage()) {
      <div class="action-bar">
        <button class="btn-primary" (click)="add.emit()">
          <ng-icon name="heroPlus" size="16" />
          Add document
        </button>
      </div>
    }
    @if (loading()) {
      <p class="loading">Loading documents…</p>
    } @else if (documents().length === 0) {
      <p class="empty">No documents uploaded for this property.</p>
    } @else {
      @for (doc of documents(); track doc.id) {
        <div
          class="lease-card"
          style="display:flex;align-items:center;justify-content:space-between;gap:1rem;"
        >
          <div>
            <p style="margin:0;font-size:1rem;font-weight:600;color:var(--slate-800)">
              {{ doc.title }}
            </p>
            @if (doc.description) {
              <p style="margin:0;font-size:0.875rem;color:var(--slate-500)">
                {{ doc.description }}
              </p>
            }
            <p style="margin:0.125rem 0 0;font-size:0.8125rem;color:var(--slate-600)">
              {{ doc.created_at | date: 'mediumDate' }}
            </p>
          </div>
          @if (canManage()) {
            <div style="display:flex;gap:0.5rem;flex-shrink:0">
              <button class="btn-icon btn-icon-primary" title="Edit" (click)="edit.emit(doc)">
                <ng-icon name="heroPencilSquare" size="14" />
                Edit
              </button>
              <button class="btn-icon btn-icon-danger" title="Delete" (click)="delete.emit(doc)">
                <ng-icon name="heroTrash" size="14" />
                Delete
              </button>
            </div>
          }
        </div>
      }
    }
  `,
})
export class PropertyDocumentsTabComponent {
  readonly documents = input<HouseDocumentWithProperty[]>([]);
  readonly loading = input(false);
  readonly canManage = input(false);
  readonly add = output<void>();
  readonly edit = output<HouseDocumentWithProperty>();
  readonly delete = output<HouseDocumentWithProperty>();
}
