import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { AskAiService, AskChart, AskDocument } from '../../core/services/ask-ai.service';
import { DocumentStorageService } from '../../core/services/document-storage.service';
import { openAsyncUrl } from '../../shared/open-external';
import { moneyWhole } from '../../shared/format';

interface ChatEntry {
  role: 'user' | 'assistant';
  text: string;
  charts?: AskChart[];
  documents?: AskDocument[];
}

const IDEAS = [
  'Which houses are vacant right now, and since when?',
  'Which houses did not pay rent in December?',
  'Chart disbursements by house for 2026',
  'How much did we collect in total in 2026, and how much went to expenses?',
  'Show me the lease for 403 Teakwood',
  'Which leases end in the next six months?',
  'Chart monthly income vs expenses for 520 S 3rd St',
  'What were our biggest expenses this year?',
  'Find inspection reports for 501 S 3rd St',
  'Compare 913 and 917 Yukon Ave: rent, income, and disbursements',
];

/** Chart series palette — design tokens, applied via style bindings. */
const SERIES_COLORS = [
  'var(--brand-700)',
  'var(--amber-600)',
  'var(--blue-550)',
  'var(--red-500)',
  'var(--purple-500)',
];

@Component({
  selector: 'app-ask-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, NgIconComponent, DatePipe],
  styles: `
    .chat-shell {
      display: flex;
      flex-direction: column;
      height: calc(100dvh - 4.5rem);
      max-width: 56rem;
      margin: 0 auto;
      padding: 1rem 1rem 0;
    }
    @media (max-width: 767px) {
      .chat-shell {
        height: calc(100dvh - 8.5rem);
      }
    }
    .chat-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding-bottom: 0.75rem;
    }
    .chat-head h1 {
      margin: 0;
      font-size: 1.375rem;
    }
    .messages {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
      padding: 0.5rem 0 1rem;
    }
    .msg {
      max-width: 88%;
      padding: 0.75rem 1rem;
      border-radius: 1rem;
      white-space: pre-wrap;
      line-height: 1.45;
    }
    .msg.user {
      align-self: flex-end;
      background: var(--brand-700, var(--brand-700));
      color: var(--white);
      border-bottom-right-radius: 0.25rem;
    }
    .msg.assistant {
      align-self: flex-start;
      background: var(--card, var(--white));
      border: 1px solid var(--line, var(--sand-200));
      border-bottom-left-radius: 0.25rem;
      width: min(88%, 44rem);
    }
    .ideas {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }
    .idea {
      border: 1px solid var(--line, var(--sand-200));
      background: var(--card, var(--white));
      border-radius: 999px;
      padding: 0.5rem 0.875rem;
      font-size: 0.9375rem;
      cursor: pointer;
      text-align: left;
    }
    .idea:hover {
      border-color: var(--brand-700, var(--brand-700));
    }
    .composer {
      display: flex;
      gap: 0.5rem;
      align-items: flex-end;
      padding: 0.75rem 0 1rem;
      border-top: 1px solid var(--line, var(--sand-200));
    }
    .composer textarea {
      flex: 1;
      resize: none;
      border: 1px solid var(--line, var(--sand-200));
      border-radius: 1rem;
      padding: 0.75rem 1rem;
      font-size: 1rem;
      font-family: inherit;
      background: var(--card, var(--white));
      color: inherit;
      min-height: 3.25rem;
      max-height: 9rem;
    }
    .thinking {
      color: var(--muted, var(--slate-500));
      font-style: italic;
    }
    .chart {
      margin-top: 0.75rem;
    }
    .chart h3 {
      margin: 0 0 0.5rem;
      font-size: 1rem;
    }
    .legend {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      font-size: 0.8125rem;
      color: var(--muted, var(--slate-500));
      margin-top: 0.375rem;
    }
    .legend span::before {
      content: '';
      display: inline-block;
      width: 0.625rem;
      height: 0.625rem;
      border-radius: 2px;
      background: var(--c);
      margin-right: 0.375rem;
    }
    .doc-cards {
      display: grid;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }
    .doc-card {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      border: 1px solid var(--line, var(--sand-200));
      border-radius: 0.75rem;
      padding: 0.625rem 0.875rem;
      background: var(--white);
      cursor: pointer;
      text-align: left;
      width: 100%;
      font: inherit;
    }
    .doc-card .doc-title {
      font-weight: 650;
    }
    .doc-card .doc-meta {
      font-size: 0.8125rem;
      color: var(--muted, var(--slate-500));
    }
  `,
  template: `
    <div class="chat-shell">
      <div class="chat-head">
        <div>
          <h1>Ask about our houses</h1>
          <p class="dhh-page-sub" style="margin:0">
            Answers come from our records — leases, statements, documents, notes.
          </p>
        </div>
        <a class="dhh-btn" routerLink="/dashboard">
          <ng-icon name="heroHome" size="16" />
          Home
        </a>
      </div>

      <div class="messages" #messagesEl>
        @if (entries().length === 0) {
          <div class="msg assistant">
            <p style="margin:0">
              Ask me anything about the houses — who paid, what a repair cost, when a lease ends, or
              to find a document. I can also chart the numbers. Try one of these:
            </p>
            <div class="ideas">
              @for (idea of ideas; track idea) {
                <button class="idea" (click)="send(idea)">{{ idea }}</button>
              }
            </div>
          </div>
        }
        @for (entry of entries(); track $index) {
          <div
            class="msg"
            [class.user]="entry.role === 'user'"
            [class.assistant]="entry.role === 'assistant'"
          >
            @for (seg of segments(entry.text); track $index) {
              @if (seg.bold) {
                <strong>{{ seg.text }}</strong>
              } @else {
                <span>{{ seg.text }}</span>
              }
            }
            @for (chart of entry.charts ?? []; track chart.title) {
              <div class="chart">
                <h3>{{ chart.title }}</h3>
                <svg
                  [attr.viewBox]="'0 0 640 300'"
                  width="100%"
                  role="img"
                  [attr.aria-label]="chart.title"
                >
                  @for (tick of ticks(chart); track tick.y) {
                    <line
                      x1="64"
                      [attr.y1]="tick.y"
                      x2="628"
                      [attr.y2]="tick.y"
                      stroke="var(--sand-200)"
                    />
                    <text
                      x="58"
                      [attr.y]="tick.y + 4"
                      text-anchor="end"
                      font-size="11"
                      fill="var(--slate-500)"
                    >
                      {{ tick.label }}
                    </text>
                  }
                  @if (chart.type === 'bar') {
                    @for (bar of bars(chart); track $index) {
                      <rect
                        [attr.x]="bar.x"
                        [attr.y]="bar.y"
                        [attr.width]="bar.w"
                        [attr.height]="bar.h"
                        [style.fill]="bar.color"
                        rx="3"
                      >
                        <title>{{ bar.tip }}</title>
                      </rect>
                    }
                  } @else {
                    @for (line of lines(chart); track line.name) {
                      <polyline
                        [attr.points]="line.points"
                        fill="none"
                        [style.stroke]="line.color"
                        stroke-width="2.5"
                      />
                      @for (pt of line.pts; track $index) {
                        <circle [attr.cx]="pt.x" [attr.cy]="pt.y" r="3.5" [style.fill]="line.color">
                          <title>{{ pt.tip }}</title>
                        </circle>
                      }
                    }
                  }
                  @for (lab of xLabels(chart); track $index) {
                    <text
                      [attr.x]="lab.x"
                      y="292"
                      text-anchor="middle"
                      font-size="11"
                      fill="var(--slate-500)"
                    >
                      {{ lab.text }}
                    </text>
                  }
                </svg>
                @if (chart.series.length > 1) {
                  <div class="legend">
                    @for (s of chart.series; track s.name; let i = $index) {
                      <span [style.--c]="color(i)">{{ s.name }}</span>
                    }
                  </div>
                }
              </div>
            }
            @if (entry.documents?.length) {
              <div class="doc-cards">
                @for (doc of entry.documents; track doc.storage_path) {
                  <button class="doc-card" (click)="openDocument(doc)">
                    <ng-icon name="heroDocumentText" size="22" />
                    <span>
                      <span class="doc-title">{{ doc.title }}</span><br />
                      <span class="doc-meta">
                        {{ doc.property ?? 'LLC' }} · {{ doc.created_at | date: 'mediumDate' }} ·
                        tap to open
                      </span>
                    </span>
                  </button>
                }
              </div>
            }
          </div>
        }
        @if (thinking()) {
          <div class="msg assistant thinking">Looking through our records…</div>
        }
      </div>

      <form class="composer" (ngSubmit)="send()">
        <textarea
          name="question"
          [(ngModel)]="question"
          rows="2"
          placeholder="Ask about rent, repairs, leases, documents…"
          aria-label="Ask a question about our houses"
          (keydown.enter)="onEnter($event)"
        ></textarea>
        <button class="dhh-btn dhh-btn--primary" type="submit" [disabled]="thinking()">
          <ng-icon name="heroPaperAirplane" size="16" />
          Ask
        </button>
      </form>
    </div>
  `,
})
export class AskPage implements OnInit {
  private readonly askAi = inject(AskAiService);
  private readonly storage = inject(DocumentStorageService);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly messagesEl = viewChild<ElementRef<HTMLDivElement>>('messagesEl');

  readonly ideas = IDEAS;
  readonly entries = signal<ChatEntry[]>([]);
  readonly thinking = signal(false);
  question = '';

  ngOnInit(): void {
    this.title.setTitle('Ask – DHH');
    const q = this.route.snapshot.queryParamMap.get('q');
    if (q) this.send(q);
  }

  onEnter(event: Event): void {
    const e = event as KeyboardEvent;
    if (!e.shiftKey) {
      e.preventDefault();
      this.send();
    }
  }

  send(text?: string): void {
    const q = (text ?? this.question).trim();
    if (!q || this.thinking()) return;
    this.question = '';
    this.entries.update((e) => [...e, { role: 'user', text: q }]);
    this.thinking.set(true);
    this.scrollDown();

    const history = this.entries()
      .filter((e) => e.text.trim().length > 0)
      .map((e) => ({ role: e.role, text: e.text }));
    this.askAi.ask(history).subscribe({
      next: (result) => {
        this.thinking.set(false);
        this.entries.update((e) => [
          ...e,
          {
            role: 'assistant',
            text: result.answer,
            charts: result.charts,
            documents: result.documents,
          },
        ]);
        this.scrollDown();
      },
      error: (err: Error) => {
        this.thinking.set(false);
        this.entries.update((e) => [
          ...e,
          {
            role: 'assistant',
            text: `Sorry — I couldn't get an answer just now (${err.message ?? 'unknown error'}). Try again in a moment.`,
          },
        ]);
        this.scrollDown();
      },
    });
  }

  openDocument(doc: AskDocument): void {
    openAsyncUrl(this.storage.getSignedUrl(doc.storage_path), () =>
      alert('Could not open document. Please try again.'),
    );
  }

  /** Minimal markdown: **bold** and `code` (rendered as plain text). */
  segments(text: string): { text: string; bold: boolean }[] {
    return text
      .split(/(\*\*[^*]+\*\*)/g)
      .filter((p) => p.length > 0)
      .map((p) =>
        p.startsWith('**') && p.endsWith('**')
          ? { text: p.slice(2, -2), bold: true }
          : { text: p.replace(/`/g, ''), bold: false },
      );
  }

  color(i: number): string {
    return SERIES_COLORS[i % SERIES_COLORS.length];
  }

  private bounds(chart: AskChart): { min: number; max: number } {
    const values = chart.series.flatMap((s) => s.values);
    return { min: Math.min(0, ...values), max: Math.max(0, ...values) || 1 };
  }

  private yFor(chart: AskChart, value: number): number {
    const { min, max } = this.bounds(chart);
    const top = 12;
    const bottom = 268;
    return bottom - ((value - min) / (max - min || 1)) * (bottom - top);
  }

  ticks(chart: AskChart): { y: number; label: string }[] {
    const { min, max } = this.bounds(chart);
    return [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const v = min + (max - min) * f;
      return {
        y: this.yFor(chart, v),
        label: Math.abs(v) >= 1000 ? `$${Math.round(v / 100) / 10}k` : `$${Math.round(v)}`,
      };
    });
  }

  xLabels(chart: AskChart): { x: number; text: string }[] {
    const n = chart.labels.length;
    const step = Math.max(1, Math.ceil(n / 12));
    return chart.labels
      .map((text, i) => ({ x: 64 + ((i + 0.5) / n) * 564, text, i }))
      .filter((l) => l.i % step === 0)
      .map(({ x, text }) => ({ x, text: text.length > 14 ? text.slice(0, 13) + '…' : text }));
  }

  bars(chart: AskChart) {
    const n = chart.labels.length;
    const groupW = 564 / n;
    const barW = Math.max(3, (groupW * 0.72) / chart.series.length);
    const zeroY = this.yFor(chart, 0);
    return chart.series.flatMap((s, si) =>
      s.values.map((v, i) => {
        const y = this.yFor(chart, v);
        return {
          x: 64 + i * groupW + groupW * 0.14 + si * barW,
          y: Math.min(y, zeroY),
          w: barW - 1,
          h: Math.max(1, Math.abs(zeroY - y)),
          color: this.color(si),
          tip: `${chart.labels[i]} · ${s.name}: ${moneyWhole(v)}`,
        };
      }),
    );
  }

  lines(chart: AskChart) {
    const n = chart.labels.length;
    return chart.series.map((s, si) => {
      const pts = s.values.map((v, i) => ({
        x: 64 + ((i + 0.5) / n) * 564,
        y: this.yFor(chart, v),
        tip: `${chart.labels[i]} · ${s.name}: ${moneyWhole(v)}`,
      }));
      return {
        name: s.name,
        color: this.color(si),
        pts,
        points: pts.map((p) => `${p.x},${p.y}`).join(' '),
      };
    });
  }

  private scrollDown(): void {
    setTimeout(() => {
      const el = this.messagesEl()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 50);
  }
}
