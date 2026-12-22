import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { BUILD_INFO } from '../../../environments/build-info';
import { environment } from '../../../environments/environment';

/** Staging-only pill: deployed commit + whether it matches latest staging branch. */
@Component({
  selector: 'app-staging-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .badge {
      position: fixed;
      right: 0.75rem;
      bottom: calc(var(--nav-bottom-height, 4rem) + 0.75rem);
      z-index: 50;
      padding: 0.3rem 0.65rem;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 600;
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #f59e0b;
      box-shadow: 0 1px 4px rgb(0 0 0 / 0.15);
    }
    .badge.current {
      background: #dcfce7;
      color: #166534;
      border-color: #22c55e;
    }
    .badge.stale {
      background: #fee2e2;
      color: #991b1b;
      border-color: #ef4444;
    }
    @media (min-width: 768px) {
      .badge {
        bottom: 0.75rem;
      }
    }
  `,
  template: `@if (visible) {
    <div
      class="badge"
      [class.current]="state() === 'current'"
      [class.stale]="state() === 'stale'"
      role="status"
    >
      {{ label() }}
    </div>
  }`,
})
export class StagingBadgeComponent implements OnInit {
  readonly visible = environment.appUrl.includes('staging.');
  readonly state = signal<'checking' | 'current' | 'stale' | 'unknown'>('checking');
  readonly label = signal('Staging: checking version…');

  async ngOnInit(): Promise<void> {
    if (!this.visible) return;
    const deployed = BUILD_INFO.sha;
    const short = deployed ? deployed.slice(0, 7) : 'unknown';
    try {
      const res = await fetch('https://api.github.com/repos/DarenTx/dhh/branches/staging');
      if (!res.ok) throw new Error(String(res.status));
      const latest = (await res.json())?.commit?.sha as string | undefined;
      if (deployed && latest && deployed === latest) {
        this.state.set('current');
        this.label.set(`Staging ${short} · current`);
      } else if (deployed && latest) {
        this.state.set('stale');
        this.label.set(`Staging ${short} · stale, latest ${latest.slice(0, 7)}`);
      } else {
        this.state.set('unknown');
        this.label.set(`Staging ${short} · version unknown`);
      }
    } catch {
      this.state.set('unknown');
      this.label.set(`Staging ${short} · could not check latest`);
    }
  }
}
