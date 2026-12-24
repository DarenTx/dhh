import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { AuthenticationService } from '../../core/auth/authentication.service';
import { Note, NotesService } from '../../core/services/notes.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import { dateTime } from '../../shared/format';
import { ButtonComponent } from '../../shared/ui/button.component';
import { CardComponent } from '../../shared/ui/card.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';

/** Pure search filter, exported for tests. Every word must match. */
export function filterLlcNotes(notes: Note[], query: string): Note[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return notes;
  return notes.filter((note) => {
    const haystack = `${note.content} ${note.created_by_email ?? ''}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

/**
 * LLC notes: facts about the business as a whole, not one house
 * ("Property taxes are paid"). Filed automatically from Telegram, or
 * added by hand here. Admin/manager only (route guard + RLS).
 */
@Component({
  selector: 'app-llc-notes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    CardComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    FormsModule,
    LoadErrorComponent,
    NgIconComponent,
    PageHeaderComponent,
  ],
  styles: `
    .search {
      width: 100%;
      margin-bottom: 1rem;
    }
    .add-note {
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
      margin-bottom: 1.25rem;
    }
    .add-note textarea {
      width: 100%;
      min-height: 4.5rem;
      resize: vertical;
    }
    .add-note-actions {
      display: flex;
      justify-content: flex-end;
    }
    .note-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.75rem;
    }
    .note-meta {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 0.375rem;
    }
    .note-author {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--slate-700);
    }
    .note-time {
      font-size: 0.75rem;
      color: var(--muted);
    }
    .note-actions {
      margin-left: auto;
      display: flex;
      gap: 0.375rem;
    }
    .note-content {
      margin: 0;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .edit-note {
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
    }
    .edit-note textarea {
      width: 100%;
      min-height: 4.5rem;
      resize: vertical;
    }
    .edit-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
    }
    .count {
      color: var(--muted);
      margin: 0 0 0.75rem;
    }
  `,
  template: `
    <div class="dhh-page">
      <app-page-header
        title="LLC notes"
        subtitle="Notes about the business as a whole — taxes, insurance, bank and accountant matters. House notes live on each house."
      />

      @if (loadError()) {
        <app-load-error what="LLC notes" [detail]="loadError()" (retry)="retryLoad()" />
      }

      <div class="add-note">
        <textarea
          class="dhh-input"
          placeholder="Add an LLC note… e.g. “Property taxes are paid.”"
          aria-label="Add an LLC note"
          [(ngModel)]="newContent"
          [disabled]="saving()"
        ></textarea>
        <div class="add-note-actions">
          <button
            app-button
            variant="primary"
            (click)="addNote()"
            [disabled]="saving() || !newContent.trim()"
          >
            <ng-icon name="heroPlus" size="16" />
            {{ saving() ? 'Saving…' : 'Add LLC note' }}
          </button>
        </div>
      </div>

      <input
        class="dhh-input search"
        type="search"
        placeholder="Search LLC notes…"
        aria-label="Search LLC notes"
        [(ngModel)]="query"
        (ngModelChange)="querySignal.set($event)"
      />

      @if (loading()) {
        <app-empty-state message="Loading LLC notes…" />
      } @else if (notes().length === 0) {
        <app-empty-state
          icon="heroPencilSquare"
          title="No LLC notes yet"
          message="Business-wide facts mentioned in the Telegram group will be filed here automatically, or add one above."
        />
      } @else if (visibleNotes().length === 0) {
        <app-empty-state
          icon="heroMagnifyingGlass"
          title="No notes match that search"
          message="Try fewer words."
        />
      } @else {
        @if (querySignal().trim()) {
          <p class="count">{{ visibleNotes().length }} of {{ notes().length }} notes</p>
        }
        <ul class="note-list">
          @for (note of visibleNotes(); track note.id) {
            <li>
              <app-card>
                <div class="note-meta">
                  <span class="note-author">{{ note.created_by_email ?? 'Family' }}</span>
                  <span class="note-time">{{ dateTime(note.created_at) }}</span>
                  <span class="note-actions">
                    <button
                      app-button
                      variant="secondary"
                      (click)="startEdit(note)"
                      [disabled]="saving()"
                    >
                      <ng-icon name="heroPencil" size="14" />
                      Edit
                    </button>
                    <button
                      app-button
                      variant="secondary"
                      (click)="removeTarget.set(note)"
                      [disabled]="saving()"
                    >
                      <ng-icon name="heroTrash" size="14" />
                      Remove
                    </button>
                  </span>
                </div>
                @if (editingId() === note.id) {
                  <div class="edit-note">
                    <textarea
                      class="dhh-input"
                      aria-label="Edit LLC note"
                      [(ngModel)]="editContent"
                      [disabled]="saving()"
                    ></textarea>
                    <div class="edit-actions">
                      <button app-button variant="secondary" (click)="editingId.set(null)">
                        Cancel
                      </button>
                      <button
                        app-button
                        variant="primary"
                        (click)="saveEdit(note)"
                        [disabled]="saving() || !editContent.trim()"
                      >
                        <ng-icon name="heroCheck" size="14" />
                        Save
                      </button>
                    </div>
                  </div>
                } @else {
                  <p class="note-content">{{ note.content }}</p>
                }
              </app-card>
            </li>
          }
        </ul>
      }

      @if (removeTarget(); as target) {
        <app-confirm-dialog
          title="Remove this LLC note?"
          confirmLabel="Remove note"
          busyLabel="Removing…"
          [busy]="saving()"
          (confirmed)="remove(target)"
          (cancelled)="removeTarget.set(null)"
        >
          <p>{{ target.content }}</p>
        </app-confirm-dialog>
      }
    </div>
  `,
})
export class LlcNotesPage implements OnInit {
  private readonly notesService = inject(NotesService);
  private readonly auth = inject(AuthenticationService);
  private readonly title = inject(Title);

  private readonly session = toSignal(this.auth.getSession(), { initialValue: null });

  readonly notes = signal<Note[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly removeTarget = signal<Note | null>(null);
  readonly querySignal = signal('');
  readonly visibleNotes = computed(() => filterLlcNotes(this.notes(), this.querySignal()));

  newContent = '';
  editContent = '';
  query = '';

  readonly dateTime = dateTime;

  ngOnInit(): void {
    this.title.setTitle('LLC notes – DHH');
    this.load();
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.notesService.getLlcNotes().subscribe({
      next: (notes) => {
        this.notes.set(notes);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  addNote(): void {
    const content = this.newContent.trim();
    if (!content || this.saving()) return;
    const email = this.session()?.user?.email ?? 'Unknown';
    this.saving.set(true);
    this.notesService.createLlcNote(content, email).subscribe({
      next: (note) => {
        this.notes.update((prev) => [note, ...prev]);
        this.newContent = '';
        this.saving.set(false);
      },
      error: (err) => {
        this.saving.set(false);
        this.loadError.set(err?.message ?? 'Could not save note.');
      },
    });
  }

  startEdit(note: Note): void {
    this.editingId.set(note.id);
    this.editContent = note.content;
  }

  saveEdit(note: Note): void {
    const content = this.editContent.trim();
    if (!content || this.saving()) return;
    this.saving.set(true);
    this.notesService.updateNoteContent(note.id, content).subscribe({
      next: (updated) => {
        this.notes.update((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        this.editingId.set(null);
        this.saving.set(false);
      },
      error: (err) => {
        this.saving.set(false);
        this.loadError.set(err?.message ?? 'Could not save note.');
      },
    });
  }

  remove(note: Note): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.notesService.deactivateNote(note.id).subscribe({
      next: () => {
        this.notes.update((prev) => prev.filter((n) => n.id !== note.id));
        this.removeTarget.set(null);
        this.saving.set(false);
      },
      error: (err) => {
        this.saving.set(false);
        this.loadError.set(err?.message ?? 'Could not remove note.');
      },
    });
  }
}
