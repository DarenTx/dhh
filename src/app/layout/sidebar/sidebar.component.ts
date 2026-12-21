import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIconComponent } from '@ng-icons/core';
import { RoleService } from '../../core/role/role.service';
import { NAV_ITEMS, NavItem } from '../nav-config';
import { AuthenticationService } from '../../core/auth/authentication.service';

@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, NgIconComponent],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: var(--brand-900);
      color: var(--brand-soft-2);
      padding: 1.625rem 1.125rem;
    }

    .nav-brand {
      padding: 0 0.25rem 1.25rem;
    }

    .nav-brand .name {
      font-size: 1.3125rem;
      font-weight: 750;
      line-height: 1.15;
    }

    .nav-brand .tagline {
      display: block;
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--brand-border);
      margin-top: 0.3125rem;
    }

    nav {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      overflow-y: auto;
    }

    .nav-section {
      font-size: 0.6875rem;
      font-weight: 750;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--brand-350);
      margin: 1.125rem 0.75rem 0.375rem;
    }

    .nav-link {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.6875rem 0.75rem;
      border-radius: var(--radius-sm);
      color: var(--brand-soft-3);
      text-decoration: none;
      font-size: 1rem;
      font-weight: 500;
      transition:
        background 0.15s,
        color 0.15s;

      &:hover {
        background: rgba(255, 255, 255, 0.07);
        color: var(--white);
      }
    }

    .nav-link.active {
      background: var(--brand-600);
      color: var(--white);
    }

    .nav-footer {
      padding-top: 0.75rem;
      border-top: 1px solid rgba(255, 255, 255, 0.14);
      margin-top: 0.75rem;
    }

    .sign-out-btn {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.6875rem 0.75rem;
      border-radius: var(--radius-sm);
      color: var(--brand-soft-3);
      font-size: 1rem;
      font-weight: 500;
      background: none;
      border: none;
      cursor: pointer;
      width: 100%;
      transition:
        background 0.15s,
        color 0.15s;

      &:hover {
        background: rgba(255, 255, 255, 0.07);
        color: var(--white);
      }
    }
  `,
  template: `
    <div class="nav-brand">
      <span class="name">Dahl Heritage Homes</span>
      <span class="tagline">Our houses, without the homework</span>
    </div>
    <nav>
      @for (item of primaryItems(); track item.path) {
        <a
          class="nav-link"
          [routerLink]="item.path"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: item.path === '/dashboard' }"
        >
          <ng-icon [name]="item.icon" size="20" />
          <span>{{ item.label }}</span>
        </a>
      }
      @if (moreItems().length > 0) {
        <p class="nav-section">More</p>
        @for (item of moreItems(); track item.path) {
          <a class="nav-link" [routerLink]="item.path" routerLinkActive="active">
            <ng-icon [name]="item.icon" size="20" />
            <span>{{ item.label }}</span>
          </a>
        }
      }
    </nav>
    <div class="nav-footer">
      <button class="sign-out-btn" (click)="signOut()">
        <ng-icon name="heroArrowRightOnRectangle" size="20" />
        <span>Sign Out</span>
      </button>
    </div>
  `,
})
export class SidebarComponent {
  private readonly roles = inject(RoleService);
  private readonly auth = inject(AuthenticationService);

  visibleItems(): NavItem[] {
    return NAV_ITEMS.filter((item) => this.isVisible(item));
  }

  primaryItems(): NavItem[] {
    return this.visibleItems().filter((item) => item.section === 'primary');
  }

  moreItems(): NavItem[] {
    return this.visibleItems().filter((item) => item.section === 'more');
  }

  signOut(): void {
    this.auth.signOut();
  }

  private isVisible(item: NavItem): boolean {
    if (item.minRole === 'all') return true;
    if (item.minRole === 'manager') return this.roles.isManagerOrAbove();
    if (item.minRole === 'admin') return this.roles.isAdmin();
    return false;
  }
}
