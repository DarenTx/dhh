import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { CardComponent } from '../../shared/ui/card.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { ButtonComponent } from '../../shared/ui/button.component';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { RoleService } from '../../core/role/role.service';
import { InboxItem, InboxService } from '../../core/services/inbox.service';
import { LoadErrorComponent } from '../../shared/components/load-error/load-error.component';

interface PreviewItem {
  id: number;
  icon: string;
  title: string;
  guess: string;
  why: string;
  options: string[];
}

/**
 * Review queue for automatically filed messages.
 *
 * There is no capture backend yet, so this page shows an honest empty
 * state. A clearly-labeled preview demonstrates how one-tap filing will
 * feel once email/text capture is connected; preview items are examples,
 * never live data, and filing one only dismisses it locally.
 */
@Component({
  selector: 'app-inbox-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    CardComponent,
    PageHeaderComponent,
    ButtonComponent,
    LoadErrorComponent,
    NgIconComponent,
  ],
  styles: `
    .empty {
      text-align: center;
      padding: 3rem 1.5rem;
    }
    .empty ng-icon {
      color: var(--brand-700);
    }
    .empty h2 {
      font-family: inherit;
      font-size: 1.5rem;
      margin: 0.75rem 0 0.5rem;
    }
    .empty p {
      color: var(--muted);
      max-width: 34rem;
      margin: 0 auto 1.25rem;
    }
    .preview-note {
      display: flex;
      gap: 0.625rem;
      align-items: flex-start;
      background: var(--amber-soft);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      padding: 1rem 1.125rem;
      margin-bottom: 1rem;
      color: var(--ink);
    }
    .preview-note p {
      margin: 0;
    }
    .queue {
      display: grid;
      gap: 1rem;
    }
    .item-title {
      font-size: 1.25rem;
      font-weight: 700;
      margin: 0 0 0.375rem;
    }
    .guess {
      color: var(--muted);
      margin: 0;
    }
    .actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-top: 0.875rem;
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
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="the inbox" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="dhh-page">
      <app-page-header
        title="Inbox"
        subtitle="When the management company emails or group-texts us, we'll read it and file it to the right house. When we're not sure which house, it will show up here — one tap, no typing."
      />

      <div style="margin-top:1.5rem">
        @if (!previewOn()) {
          @if (liveItems().length === 0) {
            <app-card>
              <app-empty-state
                icon="heroInbox"
                title="All caught up"
                message="Nothing needs a decision. When email capture can't confidently match something to a house, it will appear here for a quick tap."
              >
                <button app-button variant="secondary" (click)="previewOn.set(true)">
                  <ng-icon name="heroEye" size="16" />
                  Preview how it will work
                </button>
              </app-empty-state>
            </app-card>
          } @else {
            <div class="queue">
              @for (item of liveItems(); track item.id) {
                <app-card>
                  <p class="dhh-kicker">Needs a decision — {{ item.kind }}</p>
                  <p class="item-title">{{ item.title }}</p>
                  <p class="guess">{{ item.detail }}</p>
                  @if (canManage()) {
                    <div class="actions">
                      <button app-button variant="secondary" (click)="dismissLive(item.id)">
                        Dismiss
                      </button>
                    </div>
                  }
                </app-card>
              }
            </div>
          }
        } @else {
          <div class="preview-note">
            <ng-icon name="heroExclamationTriangle" size="20" />
            <p>
              <strong>Preview only.</strong> These are example items showing how one-tap filing will
              feel. Nothing here is real, and tapping a choice only dismisses the example.
            </p>
          </div>

          @if (previewItems().length === 0) {
            <app-card>
              <app-empty-state
                title="All caught up"
                message="That's the whole preview. In the real inbox, filed items land on the house's page."
              >
                <button app-button variant="secondary" (click)="resetPreview()">
                  See the preview again
                </button>
                <button app-button variant="secondary" (click)="previewOn.set(false)">
                  Back to the real inbox
                </button>
              </app-empty-state>
            </app-card>
          } @else {
            <div class="queue">
              @for (item of previewItems(); track item.id) {
                <app-card>
                  <p class="dhh-kicker">
                    <ng-icon [name]="item.icon" size="14" />
                    Example — where does this belong?
                  </p>
                  <p class="item-title">{{ item.title }}</p>
                  <p class="guess">
                    Our best guess: <strong>{{ item.guess }}</strong>. {{ item.why }}
                  </p>
                  @if (canManage()) {
                    <div class="actions">
                      @for (option of item.options; track option; let first = $first) {
                        <button
                          app-button
                          [variant]="first ? 'primary' : 'secondary'"
                          (click)="filePreview(item.id, option)"
                        >
                          @if (first) {
                            <ng-icon name="heroCheck" size="15" />
                          }
                          {{ option }}
                        </button>
                      }
                    </div>
                  } @else {
                    <p class="guess" style="margin-top:0.75rem">
                      A manager can file this with one tap.
                    </p>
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
        }
      </div>
    </div>
  `,
})
export class InboxPage implements OnInit {
  private readonly roles = inject(RoleService);
  private readonly inboxService = inject(InboxService);
  readonly liveItems = signal<InboxItem[]>([]);
  readonly loadError = signal<string | null>(null);
  private readonly title = inject(Title);

  readonly previewOn = signal(false);
  readonly toast = signal<string | null>(null);
  readonly previewItems = signal<PreviewItem[]>(this.examples());

  readonly canManage = this.roles.canManage;

  retryLoad(): void {
    this.loadError.set(null);
    this.loadLive();
  }

  ngOnInit(): void {
    this.title.setTitle('Inbox – DHH');
    this.loadLive();
  }

  private loadLive(): void {
    this.inboxService.getOpenItems().subscribe({
      next: (rows) => this.liveItems.set(rows),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
  }

  dismissLive(id: string): void {
    this.inboxService.dismissItem(id).subscribe({
      next: () => this.liveItems.update((items) => items.filter((i) => i.id !== id)),
      error: (err) => this.loadError.set(err?.message ?? 'Could not dismiss item.'),
    });
  }

  filePreview(id: number, where: string): void {
    this.previewItems.update((items) => items.filter((i) => i.id !== id));
    this.toast.set(
      where.startsWith('Not a house')
        ? 'Ignored. We won’t file that one. (Preview only)'
        : `Filed to ${where}. Thank you! (Preview only)`,
    );
  }

  resetPreview(): void {
    this.previewItems.set(this.examples());
    this.toast.set(null);
  }

  private examples(): PreviewItem[] {
    return [
      {
        id: 1,
        icon: 'heroChatBubbleLeftRight',
        title: '“Water heater is making a popping noise again.”',
        guess: '410 N Mustang Rd',
        why: 'The same house had a water-heater repair in March.',
        options: ['410 N Mustang Rd', '403 N Mustang Rd', 'Not a house — ignore'],
      },
      {
        id: 2,
        icon: 'heroEnvelope',
        title: 'Invoice: HVAC service call, $285',
        guess: '907 W Main St',
        why: 'The invoice mentions the address in small print.',
        options: ['907 W Main St', '913 W Main St', 'Not a house — ignore'],
      },
      {
        id: 3,
        icon: 'heroPhoto',
        title: 'Photo of a fence repair',
        guess: '501 S 6th St',
        why: 'Sent right after a text about 501’s fence.',
        options: ['501 S 6th St', '503 S 6th St', '520 S 6th St'],
      },
    ];
  }
}
