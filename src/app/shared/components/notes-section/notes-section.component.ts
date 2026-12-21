import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { EmptyStateComponent } from '../../ui/empty-state.component';
import { ButtonComponent } from '../../ui/button.component';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthenticationService } from '../../../core/auth/authentication.service';
import { NotesService, NoteEntityType, Note } from '../../../core/services/notes.service';
import { RoleService } from '../../../core/role/role.service';
import { LoadErrorComponent } from '../load-error/load-error.component';
import { dateTime } from '../../format';

@Component({
  selector: 'app-notes-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent, ButtonComponent, LoadErrorComponent, FormsModule],
  styles: `
    :host {
      display: block;
    }

    .notes-header {
      font-size: 1.125rem;
      font-weight: 600;
      color: var(--slate-800);
      margin: 0 0 1rem;
    }

    .note-list {
      list-style: none;
      margin: 0 0 1.5rem;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .note-card {
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.5rem;
      padding: 0.875rem 1rem;
    }

    .note-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.375rem;
    }

    .note-author {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--slate-700);
    }

    .note-time {
      font-size: 0.75rem;
      color: var(--slate-600);
      white-space: nowrap;
    }

    .note-content {
      font-size: 0.9375rem;
      color: var(--slate-800);
      white-space: pre-wrap;
      word-break: break-word;
    }

    .empty-state {
      color: var(--slate-600);
      font-size: 0.9375rem;
      margin: 0 0 1.5rem;
    }

    .add-note {
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
    }

    .add-note textarea {
      width: 100%;
      min-height: 5rem;
      padding: 0.625rem 0.75rem;
      border: 1px solid var(--slate-200);
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      font-family: inherit;
      resize: vertical;
      color: var(--slate-800);
      box-sizing: border-box;

      &:focus {
        outline: none;
        border-color: var(--brand-500);
        box-shadow: 0 0 0 2px var(--focus-ring);
      }
    }

    .add-note-actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="notes" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <h3 class="notes-header">Notes</h3>

    @if (loading()) {
      <app-empty-state message="Loading…" />
    } @else if (notes().length === 0) {
      <app-empty-state message="No notes yet." />
    } @else {
      <ul class="note-list">
        @for (note of notes(); track note.id) {
          <li class="note-card">
            <div class="note-meta">
              <span class="note-author">{{ note.created_by_email ?? 'Unknown' }}</span>
              <span class="note-time">{{ dateTime(note.created_at) }}</span>
              @if (canManage()) {
                <button
                  app-button
                  variant="icon-danger"
                  title="Remove note"
                  (click)="deactivate(note)"
                  [disabled]="saving()"
                >
                  ✕
                </button>
              }
            </div>
            <p class="note-content">{{ note.content }}</p>
          </li>
        }
      </ul>
    }

    <div class="add-note">
      <textarea placeholder="Add a note…" [(ngModel)]="newContent" [disabled]="saving()"></textarea>
      <div class="add-note-actions">
        <button
          app-button
          variant="primary"
          (click)="addNote()"
          [disabled]="saving() || !newContent.trim()"
        >
          {{ saving() ? 'Saving…' : 'Add Note' }}
        </button>
      </div>
    </div>
  `,
})
export class NotesSectionComponent {
  readonly entityType = input.required<NoteEntityType>();
  readonly entityId = input.required<string>();

  private readonly notesService = inject(NotesService);
  private readonly roles = inject(RoleService);
  private readonly auth = inject(AuthenticationService);

  private readonly session = toSignal(this.auth.getSession(), { initialValue: null });

  readonly notes = signal<Note[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  newContent = '';

  readonly canManage = this.roles.canManage;

  retryLoad(): void {
    this.loadError.set(null);
    this.loadNotes();
  }

  constructor() {
    effect(() => {
      const id = this.entityId();
      if (!id) return;
      this.loadNotes();
    });
  }

  private loadNotes(): void {
    this.loading.set(true);
    this.notesService.getNotes(this.entityType(), this.entityId()).subscribe({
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
    this.notesService.createNote(this.entityType(), this.entityId(), content, email).subscribe({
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

  deactivate(note: Note): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.notesService.deactivateNote(note.id).subscribe({
      next: () => {
        this.notes.update((prev) => prev.filter((n) => n.id !== note.id));
        this.saving.set(false);
      },
      error: (err) => {
        this.saving.set(false);
        this.loadError.set(err?.message ?? 'Could not save note.');
      },
    });
  }

  readonly dateTime = dateTime;
}
