import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { RoleService } from '../../core/role/role.service';
import {
  confidencePercent,
  guessedPropertyId,
  inboxDisplayTitle,
  InboxItem,
  InboxService,
  isImagePayload,
  PropertyOption,
} from '../../core/services/inbox.service';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { BadgeComponent, BadgeVariant } from '../../shared/ui/badge.component';
import { ButtonComponent } from '../../shared/ui/button.component';
import { CardComponent } from '../../shared/ui/card.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { FieldComponent } from '../../shared/ui/field.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';

/** One queue row plus its editable filing state. */
interface InboxRow {
  item: InboxItem;
  title: string;
  selectedPropertyId: string;
  previewUrl: string | null;
  busy: boolean;
}

/**
 * Review queue for emailed documents.
 *
 * The capture backend stores each attachment and queues it here with
 * Gemini's title/summary and guessed house (or LLC-wide). One tap
 * files it to the guessed house; the picker, editable title and
 * LLC-wide button cover the corrections. Dismiss deletes the stored
 * file and can blocklist it forever. While auto-file is off (the
 * default), every captured document waits here for approval.
 */
@Component({
  selector: 'app-inbox-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ConfirmDialogComponent,
    DatePipe,
    EmptyStateComponent,
    FieldComponent,
    LoadErrorComponent,
    NgIconComponent,
    PageHeaderComponent,
  ],
  styles: `
    .queue {
      display: grid;
      gap: 1rem;
    }
    .badges {
      display: flex;
      gap: 0.375rem;
      flex-wrap: wrap;
      margin-bottom: 0.625rem;
    }
    .item-title {
      font-size: 1.25rem;
      font-weight: 700;
      margin: 0 0 0.375rem;
    }
    .summary,
    .meta {
      color: var(--muted);
      margin: 0 0 0.375rem;
    }
    .meta {
      font-size: 0.875rem;
    }
    .guess {
      margin: 0 0 0.75rem;
    }
    .item-error {
      display: flex;
      gap: 0.5rem;
      align-items: flex-start;
      background: var(--amber-soft);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      padding: 0.75rem 0.875rem;
      margin: 0 0 0.75rem;
    }
    .item-error p {
      margin: 0;
    }
    .thumb {
      display: block;
      max-width: 100%;
      max-height: 16rem;
      border-radius: var(--radius);
      border: 1px solid var(--line);
      margin-bottom: 0.75rem;
      object-fit: contain;
    }
    .edit-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem;
      margin-bottom: 0.875rem;
    }
    @media (max-width: 639px) {
      .edit-grid {
        grid-template-columns: 1fr;
      }
    }
    .actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      align-items: center;
    }
    .actions .spacer {
      flex: 1;
    }
    .toast {
      background: var(--brand-900);
      color: var(--white);
      border-radius: 999px;
      padding: 0.75rem 1.125rem;
      font-weight: 650;
      margin-top: 1rem;
      display: inline-block;
    }
    .action-error {
      display: flex;
      gap: 0.625rem;
      align-items: flex-start;
      background: var(--red-soft);
      border: 1px solid var(--red);
      border-radius: var(--radius);
      padding: 0.875rem 1rem;
      margin-bottom: 1rem;
      color: var(--ink);
    }
    .action-error p {
      margin: 0;
    }
    .auto-file {
      display: flex;
      gap: 0.625rem;
      align-items: flex-start;
      max-width: 22rem;
    }
    .auto-file input {
      width: 1.125rem;
      height: 1.125rem;
      margin-top: 0.1875rem;
      flex-shrink: 0;
      accent-color: var(--brand-700);
    }
    .auto-file .label {
      font-weight: 650;
      display: block;
    }
    .auto-file .hint {
      color: var(--muted);
      font-size: 0.875rem;
      display: block;
    }
    .blocklist {
      display: flex;
      gap: 0.5rem;
      align-items: flex-start;
      margin-top: 0.75rem;
      font-weight: 600;
    }
    .blocklist input {
      width: 1.125rem;
      height: 1.125rem;
      margin-top: 0.125rem;
      accent-color: var(--brand-700);
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="the inbox" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="dhh-page">
      <app-page-header
        title="Inbox"
        subtitle="Documents emailed to us land here with our best guess at the house. Check it, fix anything that's off, and file it with one tap."
      >
        @if (canManage() && autoFile() !== null) {
          <label class="auto-file">
            <input
              type="checkbox"
              [checked]="autoFile()"
              [disabled]="autoFileBusy()"
              (change)="toggleAutoFile($event)"
            />
            <span>
              <span class="label">Auto-file documents</span>
              <span class="hint">
                @if (autoFile()) {
                  On: confident documents from Momentum file themselves; everything else — and
                  anything from other senders — waits here.
                } @else {
                  Off: every captured document queues here for approval before filing.
                }
              </span>
            </span>
          </label>
        }
      </app-page-header>

      @if (actionError()) {
        <div class="action-error" role="alert">
          <ng-icon name="heroExclamationTriangle" size="20" />
          <p>{{ actionError() }}</p>
        </div>
      }

      @if (!loading() && !loadError() && rows().length === 0) {
        <app-card>
          <app-empty-state
            icon="heroInbox"
            title="All caught up"
            message="Nothing needs a decision. When a document is emailed to us, it will appear here for a quick check before filing."
          />
        </app-card>
      } @else {
        <div class="queue">
          @for (row of rows(); track row.item.id) {
            <app-card>
              <div class="badges">
                <app-badge variant="info">{{ kindLabel(row.item) }}</app-badge>
                @if (confidence(row.item) !== null) {
                  <app-badge [variant]="confidenceVariant(row.item)">
                    {{ confidence(row.item) }}% confident
                  </app-badge>
                }
                @if (row.item.payload.scope === 'llc' && !guessedId(row.item)) {
                  <app-badge variant="purple">Looks LLC-wide</app-badge>
                }
                @if (row.item.payload.sender_trusted === false) {
                  <app-badge variant="warn">Unknown sender — approval required</app-badge>
                }
              </div>

              <p class="item-title">{{ displayTitle(row.item) }}</p>
              @if (row.item.payload.summary || row.item.detail) {
                <p class="summary">{{ row.item.payload.summary ?? row.item.detail }}</p>
              }
              @if (row.item.payload.from || row.item.payload.subject) {
                <p class="meta">
                  <ng-icon name="heroEnvelope" size="14" />
                  {{ row.item.payload.from }}
                  @if (row.item.payload.subject) {
                    — “{{ row.item.payload.subject }}”
                  }
                </p>
              }
              <p class="meta">
                {{ row.item.created_at | date: 'mediumDate' }}
                @if (row.item.payload.original_name) {
                  · {{ row.item.payload.original_name }}
                }
              </p>

              @if (row.item.payload.error) {
                <div class="item-error" role="alert">
                  <ng-icon name="heroExclamationTriangle" size="18" />
                  <p>
                    <strong>We couldn't read this one automatically.</strong>
                    {{ row.item.payload.error }} You can still file or dismiss it below.
                  </p>
                </div>
              }

              @if (row.previewUrl && isImage(row.item)) {
                <a [href]="row.previewUrl" target="_blank" rel="noopener">
                  <img class="thumb" [src]="row.previewUrl" [alt]="displayTitle(row.item)" />
                </a>
              }

              @if (guessedAddress(row.item)) {
                <p class="guess">
                  Our best guess: <strong>{{ guessedAddress(row.item) }}</strong>
                </p>
              } @else if (row.item.payload.scope !== 'llc') {
                <p class="guess">We're not sure which house this belongs to.</p>
              }

              @if (canManage()) {
                @if (row.item.payload.storage_path) {
                  <div class="edit-grid">
                    <app-field label="Title" [forId]="'title-' + row.item.id">
                      <input
                        [id]="'title-' + row.item.id"
                        type="text"
                        [value]="row.title"
                        [disabled]="row.busy"
                        (input)="setTitle(row.item.id, $event)"
                      />
                    </app-field>
                    <app-field label="House" [forId]="'house-' + row.item.id">
                      <select
                        [id]="'house-' + row.item.id"
                        [value]="row.selectedPropertyId"
                        [disabled]="row.busy"
                        (change)="setHouse(row.item.id, $event)"
                      >
                        <option value="">Choose a house…</option>
                        @for (property of properties(); track property.id) {
                          <option [value]="property.id">{{ property.address_line1 }}</option>
                        }
                      </select>
                    </app-field>
                  </div>
                }

                <div class="actions">
                  @if (row.item.payload.storage_path) {
                    <button
                      app-button
                      [variant]="houseVariant(row)"
                      [disabled]="row.busy || !row.selectedPropertyId || !row.title.trim()"
                      [loading]="row.busy"
                      (click)="fileToHouse(row)"
                    >
                      <ng-icon name="heroCheck" size="15" />
                      {{ fileToLabel(row) }}
                    </button>
                    <button
                      app-button
                      [variant]="llcVariant(row)"
                      [disabled]="row.busy || !row.title.trim()"
                      (click)="fileAsLlc(row)"
                    >
                      <ng-icon name="heroBuildingOffice2" size="15" />
                      File as LLC-wide
                    </button>
                    @if (row.previewUrl && !isImage(row.item)) {
                      <a
                        app-button
                        variant="secondary"
                        [href]="row.previewUrl"
                        target="_blank"
                        rel="noopener"
                      >
                        <ng-icon name="heroEye" size="15" />
                        Open file
                      </a>
                    }
                  }
                  <span class="spacer"></span>
                  <button
                    app-button
                    variant="danger-ghost"
                    [disabled]="row.busy"
                    (click)="askDismiss(row)"
                  >
                    <ng-icon name="heroTrash" size="15" />
                    Dismiss
                  </button>
                </div>
              } @else {
                <p class="meta">An owner can file this with one tap.</p>
              }
            </app-card>
          }
        </div>
      }

      @if (toast()) {
        <div>
          <span class="toast">{{ toast() }}</span>
        </div>
      }
    </div>

    @if (dismissing(); as row) {
      <app-confirm-dialog
        title="Dismiss this document?"
        confirmLabel="Dismiss"
        busyLabel="Dismissing…"
        [busy]="row.busy"
        (confirmed)="confirmDismiss()"
        (cancelled)="dismissing.set(null)"
      >
        <p>
          “{{ displayTitle(row.item) }}” will be removed from the inbox
          @if (row.item.payload.storage_path) {
            and its stored file deleted
          }
          . This can't be undone.
        </p>
        @if (row.item.payload.sha256) {
          <label class="blocklist">
            <input
              type="checkbox"
              [checked]="blocklist()"
              (change)="blocklist.set($any($event.target).checked)"
            />
            <span>Always ignore this file if it's emailed again</span>
          </label>
        }
      </app-confirm-dialog>
    }
  `,
})
export class InboxPage implements OnInit {
  private readonly roles = inject(RoleService);
  private readonly inboxService = inject(InboxService);
  private readonly title = inject(Title);

  readonly rows = signal<InboxRow[]>([]);
  readonly properties = signal<PropertyOption[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly toast = signal<string | null>(null);
  /** null = setting unavailable (backend not landed); toggle stays hidden. */
  readonly autoFile = signal<boolean | null>(null);
  readonly autoFileBusy = signal(false);
  readonly dismissing = signal<InboxRow | null>(null);
  readonly blocklist = signal(false);

  readonly canManage = this.roles.canManage;

  ngOnInit(): void {
    this.title.setTitle('Inbox – DHH');
    this.load();
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.inboxService.getOpenItems().subscribe({
      next: (items) => {
        this.loading.set(false);
        this.rows.set(
          items.map((item) => ({
            item,
            title: inboxDisplayTitle(item),
            selectedPropertyId: guessedPropertyId(item) ?? '',
            previewUrl: null,
            busy: false,
          })),
        );
        for (const item of items) {
          if (item.payload.storage_path) this.loadPreview(item);
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
    this.inboxService.getPropertyOptions().subscribe({
      next: (properties) => this.properties.set(properties),
      error: () =>
        this.actionError.set(
          "Couldn't load the house list, so the picker is empty. Filing to the guessed house or LLC-wide still works.",
        ),
    });
    this.inboxService.getAutoFile().subscribe({
      next: (value) => this.autoFile.set(value),
      error: () => this.autoFile.set(null),
    });
  }

  private loadPreview(item: InboxItem): void {
    this.inboxService.getPreviewUrl(item).subscribe({
      next: (url) => this.patchRow(item.id, { previewUrl: url }),
      // A missing preview never blocks filing; the card just has no thumbnail/link.
      error: () => undefined,
    });
  }

  toggleAutoFile(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    const previous = this.autoFile();
    this.autoFile.set(enabled);
    this.autoFileBusy.set(true);
    this.actionError.set(null);
    this.inboxService.setAutoFile(enabled).subscribe({
      next: () => {
        this.autoFileBusy.set(false);
        this.toast.set(
          enabled
            ? 'Auto-file is on. Confident documents will file themselves.'
            : 'Auto-file is off. Documents will queue here for approval.',
        );
      },
      error: (err) => {
        this.autoFileBusy.set(false);
        this.autoFile.set(previous);
        this.actionError.set(err?.message ?? "Couldn't change the auto-file setting.");
      },
    });
  }

  setTitle(id: string, event: Event): void {
    this.patchRow(id, { title: (event.target as HTMLInputElement).value });
  }

  setHouse(id: string, event: Event): void {
    this.patchRow(id, { selectedPropertyId: (event.target as HTMLSelectElement).value });
  }

  fileToHouse(row: InboxRow): void {
    if (!row.selectedPropertyId) return;
    this.file(row, row.selectedPropertyId, `Filed to ${this.addressFor(row.selectedPropertyId)}.`);
  }

  fileAsLlc(row: InboxRow): void {
    this.file(row, null, 'Filed as LLC-wide.');
  }

  private file(row: InboxRow, propertyId: string | null, doneMessage: string): void {
    this.patchRow(row.item.id, { busy: true });
    this.actionError.set(null);
    this.inboxService.fileItem(row.item, { title: row.title, propertyId }).subscribe({
      next: () => {
        this.rows.update((rows) => rows.filter((r) => r.item.id !== row.item.id));
        this.toast.set(doneMessage);
      },
      error: (err) => {
        this.patchRow(row.item.id, { busy: false });
        this.actionError.set(err?.message ?? "Couldn't file that document. Try again.");
      },
    });
  }

  askDismiss(row: InboxRow): void {
    this.blocklist.set(false);
    this.dismissing.set(row);
  }

  confirmDismiss(): void {
    const row = this.dismissing();
    if (!row) return;
    this.patchRow(row.item.id, { busy: true });
    this.dismissing.set({ ...row, busy: true });
    this.actionError.set(null);
    this.inboxService.dismissItem(row.item, { blocklist: this.blocklist() }).subscribe({
      next: () => {
        this.rows.update((rows) => rows.filter((r) => r.item.id !== row.item.id));
        this.dismissing.set(null);
        this.toast.set(
          this.blocklist() ? 'Dismissed. That file will always be ignored.' : 'Dismissed.',
        );
      },
      error: (err) => {
        this.patchRow(row.item.id, { busy: false });
        this.dismissing.set(null);
        this.actionError.set(err?.message ?? "Couldn't dismiss that document. Try again.");
      },
    });
  }

  // --- display helpers -------------------------------------------------

  displayTitle(item: InboxItem): string {
    return inboxDisplayTitle(item);
  }

  kindLabel(item: InboxItem): string {
    const kind = item.payload.kind ?? item.kind ?? 'document';
    return kind.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  confidence(item: InboxItem): number | null {
    return confidencePercent(item.payload.confidence);
  }

  confidenceVariant(item: InboxItem): BadgeVariant {
    const pct = this.confidence(item) ?? 0;
    return pct >= 80 ? 'success' : pct >= 50 ? 'warn' : 'danger';
  }

  guessedId(item: InboxItem): string | null {
    return guessedPropertyId(item);
  }

  guessedAddress(item: InboxItem): string | null {
    if (item.payload.property_address) return item.payload.property_address;
    const id = guessedPropertyId(item);
    return id ? this.addressFor(id) : null;
  }

  isImage(item: InboxItem): boolean {
    return isImagePayload(item.payload);
  }

  fileToLabel(row: InboxRow): string {
    return row.selectedPropertyId
      ? `File to ${this.addressFor(row.selectedPropertyId)}`
      : 'File to house';
  }

  houseVariant(row: InboxRow): 'primary' | 'secondary' {
    // Primary when we guessed a house (or the user picked one), unless
    // the guess was LLC-wide and the picker is still untouched.
    const llcGuess = row.item.payload.scope === 'llc' && !guessedPropertyId(row.item);
    return row.selectedPropertyId && !llcGuess ? 'primary' : 'secondary';
  }

  llcVariant(row: InboxRow): 'primary' | 'secondary' {
    return row.item.payload.scope === 'llc' && !guessedPropertyId(row.item)
      ? 'primary'
      : 'secondary';
  }

  private addressFor(propertyId: string): string {
    return (
      this.properties().find((p) => p.id === propertyId)?.address_line1 ??
      this.rows().find((r) => guessedPropertyId(r.item) === propertyId)?.item.payload
        .property_address ??
      'the selected house'
    );
  }

  private patchRow(id: string, patch: Partial<InboxRow>): void {
    this.rows.update((rows) => rows.map((r) => (r.item.id === id ? { ...r, ...patch } : r)));
  }
}
