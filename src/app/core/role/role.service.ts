import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { AuthenticationService } from '../auth/authentication.service';
import { roleFromSession, UserRoleOrNull } from './user-role';

export type { UserRole, UserRoleOrNull } from './user-role';

@Injectable({ providedIn: 'root' })
export class RoleService {
  private readonly auth = inject(AuthenticationService);

  readonly role = toSignal(this.auth.getSession().pipe(map(roleFromSession)), {
    initialValue: null as UserRoleOrNull,
  });

  /** Reactive manager check for templates (was copy-pasted canManage() methods). */
  readonly canManage = computed(() => this.role() === 'admin' || this.role() === 'manager');
  readonly isAdminSignal = computed(() => this.role() === 'admin');

  isAdmin(): boolean {
    return this.isAdminSignal();
  }

  isManagerOrAbove(): boolean {
    return this.canManage();
  }

  canViewFinancials(): boolean {
    return this.canManage();
  }
}
