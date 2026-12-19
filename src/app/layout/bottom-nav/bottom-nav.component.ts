import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIconComponent } from '@ng-icons/core';
import { RoleService } from '../../core/role/role.service';
import { NAV_ITEMS, NavItem } from '../nav-config';
import { AuthenticationService } from '../../core/auth/authentication.service';
import { ApprovalService } from '../../core/services/approval.service';

@Component({
  selector: 'app-bottom-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, NgIconComponent],
  styles: `
    :host {
      display: flex;
      align-items: stretch;
      background: var(--brand-900);
      border-top: 1px solid rgba(255,255,255,0.12);
      height: 100%;
      position: relative;
    }

    .nav-link {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.25rem;
      padding: 0.375rem 0.25rem;
      color: #b9cbbd;
      text-decoration: none;
      font-size: 0.75rem;
      font-weight: 500;
      transition: color 0.15s;
      min-width: 0;
    }

    .nav-link.active,
    .nav-link.more-open {
      color: #fff;
    }

    .label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 100%;
    }

    .more-btn {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.25rem;
      padding: 0.375rem 0.25rem;
      color: #b9cbbd;
      font-size: 0.75rem;
      font-weight: 500;
      background: none;
      border: none;
      cursor: pointer;
      transition: color 0.15s;
      min-width: 0;
    }

    .more-btn.more-open {
      color: #fff;
    }

    .overflow-panel {
      position: absolute;
      bottom: 100%;
      right: 0;
      min-width: 14rem;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 0.75rem 0.75rem 0 0;
      box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.12);
      padding: 0.5rem 0;
      z-index: 50;
    }

    .overflow-link {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.75rem 1.25rem;
      color: var(--ink);
      text-decoration: none;
      font-size: 0.9375rem;
      font-weight: 500;
      transition:
        background 0.12s,
        color 0.12s;
    }

    .overflow-link:hover {
      background: var(--brand-soft);
      color: var(--ink);
    }

    .overflow-link.active {
      background: var(--brand-soft);
      color: #fff;
    }

    .overflow-divider {
      height: 1px;
      background: var(--line);
      margin: 0.25rem 0;
    }

    .overflow-sign-out {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.75rem 1.25rem;
      color: #c53030;
      font-size: 0.9375rem;
      font-weight: 500;
      background: none;
      border: none;
      cursor: pointer;
      width: 100%;
      transition: background 0.12s;

      &:hover {
        background: #fff5f5;
      }
    }

    .icon-wrap {
      position: relative;
      display: inline-flex;
    }

    .badge {
      position: absolute;
      top: -0.3125rem;
      right: -0.4375rem;
      min-width: 1rem;
      height: 1rem;
      padding: 0 0.1875rem;
      background: var(--amber-bright);
      color: #3a2a05;
      border-radius: 9999px;
      font-size: 0.625rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
    }
  `,
  template: `
    @for (item of pinnedItems(); track item.path) {
      <a
        class="nav-link"
        [routerLink]="item.path"
        routerLinkActive="active"
        [routerLinkActiveOptions]="{ exact: item.path === '/dashboard' }"
      >
        <span class="icon-wrap">
          <ng-icon [name]="item.icon" size="20" />
          @if (badgeFor(item); as count) {
            <span class="badge">{{ count }}</span>
          }
        </span>
        <span class="label">{{ item.label }}</span>
      </a>
    }

    @if (overflowItems().length > 0) {
      <button
        class="more-btn"
        [class.more-open]="menuOpen()"
        (click)="toggleMenu($event)"
        aria-label="More navigation options"
        [attr.aria-expanded]="menuOpen()"
      >
        <ng-icon name="heroEllipsisHorizontal" size="20" />
        <span class="label">More</span>
      </button>

      @if (menuOpen()) {
        <div class="overflow-panel" role="menu">
          @for (item of overflowItems(); track item.path) {
            <a
              class="overflow-link"
              [routerLink]="item.path"
              routerLinkActive="active"
              role="menuitem"
              (click)="menuOpen.set(false)"
            >
              <span class="icon-wrap" style="position:relative;display:inline-flex">
                <ng-icon [name]="item.icon" size="20" />
              </span>
              {{ item.label }}
            </a>
          }
          <div class="overflow-divider"></div>
          <button class="overflow-sign-out" role="menuitem" (click)="signOut()">
            <ng-icon name="heroArrowRightOnRectangle" size="20" />
            Sign Out
          </button>
        </div>
      }
    }
  `,
})
export class BottomNavComponent {
  private readonly roles = inject(RoleService);
  private readonly auth = inject(AuthenticationService);
  private readonly approvals = inject(ApprovalService);

  private readonly pendingApprovals = toSignal(
    this.approvals.getPendingCountForMe().pipe(catchError(() => of(0))),
    { initialValue: 0 },
  );

  badgeFor(item: NavItem): number {
    if (item.badge === 'approvals' && this.roles.isManagerOrAbove()) {
      return this.pendingApprovals();
    }
    return 0;
  }

  readonly menuOpen = signal(false);

  pinnedItems(): NavItem[] {
    return NAV_ITEMS.filter((item) => item.bottomNav && this.isVisible(item));
  }

  overflowItems(): NavItem[] {
    return NAV_ITEMS.filter((item) => !item.bottomNav && this.isVisible(item));
  }

  signOut(): void {
    this.menuOpen.set(false);
    this.auth.signOut();
  }

  toggleMenu(event: Event): void {
    event.stopPropagation();
    this.menuOpen.update((v) => !v);
  }

  @HostListener('document:click')
  closeMenu(): void {
    this.menuOpen.set(false);
  }

  private isVisible(item: NavItem): boolean {
    if (item.minRole === 'all') return true;
    if (item.minRole === 'manager') return this.roles.isManagerOrAbove();
    if (item.minRole === 'admin') return this.roles.isAdmin();
    return false;
  }
}
