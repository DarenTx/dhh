import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { BadgeComponent } from '../../shared/ui/badge.component';
import { ButtonComponent } from '../../shared/ui/button.component';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { NgIconComponent } from '@ng-icons/core';
import { AuthenticationService } from '../../core/auth/authentication.service';
import { AdminService, UserRecord, UserRole } from '../../core/services/admin.service';
import { map } from 'rxjs';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, roleLabel } from '../../core/role/user-role';

@Component({
  selector: 'app-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeaderComponent,
    BadgeComponent,
    ButtonComponent,
    ReactiveFormsModule,
    NgIconComponent,
  ],
  styles: `
    :host {
      display: block;
    }

    h1 {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--slate-800);
    }

    .section {
      padding: 1.5rem;
      max-width: 56rem;
    }

    h2 {
      font-size: 1.125rem;
      font-weight: 600;
      margin: 0 0 1rem;
      color: var(--slate-800);
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9375rem;
    }

    th {
      text-align: left;
      padding: 0.5rem 0.75rem;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--slate-500);
      border-bottom: 2px solid var(--slate-200);
    }

    td {
      padding: 0.75rem;
      border-bottom: 1px solid var(--slate-100);
      color: var(--slate-700);
    }

    .badge {
      display: inline-block;
      padding: 0.125rem 0.5rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 600;
    }

    .badge-admin {
      background: var(--blue-50);
      color: var(--blue-700);
    }
    .badge-owner {
      background: var(--green-soft);
      color: var(--green-800);
    }
    .badge-view-only {
      background: var(--purple-50);
      color: var(--purple-800);
    }
    .badge-active {
      background: var(--green-soft);
      color: var(--green-800);
    }
    .badge-inactive {
      background: var(--danger-soft);
      color: var(--danger-dark);
    }

    .invite-card {
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.75rem;
      padding: 1.5rem;
      max-width: 28rem;
    }

    .form-group {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      margin-bottom: 1rem;
    }

    label {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--slate-700);
    }

    input,
    select {
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--slate-300);
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      color: var(--slate-800);
      outline: none;

      &:focus {
        border-color: var(--brand-500);
        box-shadow: 0 0 0 3px var(--focus-ring);
      }
    }

    .error-text {
      font-size: 0.8125rem;
      color: var(--danger-dark);
    }

    .btn {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      font-weight: 600;
      cursor: pointer;
      border: none;
      transition: opacity 0.15s;

      &:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
    }

    .avatar {
      width: 2rem;
      height: 2rem;
      border-radius: 9999px;
      object-fit: cover;
    }
    .avatar-placeholder {
      width: 2rem;
      height: 2rem;
      border-radius: 9999px;
      background: var(--slate-200);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--slate-500);
    }
    .user-cell {
      display: flex;
      align-items: center;
      gap: 0.625rem;
    }
    .user-name {
      font-weight: 500;
      color: var(--slate-800);
    }
    .user-email {
      font-size: 0.8125rem;
      color: var(--slate-500);
    }

    .role-descriptions {
      display: grid;
      gap: 0.75rem;
      max-width: 56rem;
    }
    .role-description {
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.75rem;
      padding: 1rem 1.25rem;
    }
    .role-description h3 {
      margin: 0 0 0.25rem;
      font-size: 1rem;
      color: var(--slate-800);
    }
    .role-description p {
      margin: 0;
      color: var(--slate-600);
      line-height: 1.5;
    }
    .role-hint {
      margin: 0.375rem 0 0;
      font-size: 0.8125rem;
      color: var(--slate-600);
      line-height: 1.45;
    }

    .success-msg {
      color: var(--green-800);
      font-size: 0.9375rem;
      margin-top: 0.75rem;
    }
    .error-msg {
      color: var(--danger-dark);
      font-size: 0.9375rem;
      margin-top: 0.75rem;
    }
  `,
  template: `
    <app-page-header title="Admin" />

    <div class="section">
      <h2>Users</h2>

      @if (loadError()) {
        <p class="error-msg">Failed to load users: {{ loadError() }}</p>
      } @else {
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (user of users(); track user.user_id) {
              <tr>
                <td>
                  <div class="user-cell">
                    @if (user.avatar_url) {
                      <img class="avatar" [src]="user.avatar_url" [alt]="user.email" />
                    } @else {
                      <span class="avatar-placeholder">{{
                        (user.first_name?.[0] ?? user.email[0]).toUpperCase()
                      }}</span>
                    }
                    <div>
                      @if (user.first_name || user.last_name) {
                        <div class="user-name">{{ user.first_name }} {{ user.last_name }}</div>
                      }
                      <div class="user-email">{{ user.email }}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <app-badge
                    [variant]="
                      user.role === 'admin'
                        ? 'info'
                        : user.role === 'manager'
                          ? 'success'
                          : 'purple'
                    "
                    >{{ roleLabel(user.role) }}</app-badge
                  >
                </td>
                <td>
                  <app-badge [variant]="user.is_active ? 'success' : 'danger'">{{
                    user.is_active ? 'Active' : 'Inactive'
                  }}</app-badge>
                </td>
                <td>
                  @if (user.user_id !== currentUserId()) {
                    @if (user.is_active) {
                      <button app-button variant="danger" (click)="deactivate(user)">
                        Deactivate
                      </button>
                    } @else {
                      <button app-button variant="primary" (click)="reactivate(user)">
                        Reactivate
                      </button>
                    }
                  } @else {
                    <button app-button variant="danger" disabled>Deactivate</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>

    <div class="section">
      <h2>Roles</h2>
      <div class="role-descriptions">
        @for (role of roleOptions; track role) {
          <div class="role-description">
            <h3>{{ roleLabels[role] }}</h3>
            <p>{{ roleDescriptions[role] }}</p>
          </div>
        }
      </div>
    </div>

    <div class="section">
      <h2>Invite User</h2>
      <div class="invite-card">
        <form [formGroup]="inviteForm" (ngSubmit)="invite()">
          <div class="form-group">
            <label for="first-name">First Name</label>
            <input id="first-name" type="text" formControlName="firstName" placeholder="Jane" />
          </div>
          <div class="form-group">
            <label for="last-name">Last Name</label>
            <input id="last-name" type="text" formControlName="lastName" placeholder="Smith" />
          </div>
          <div class="form-group">
            <label for="email">Email</label>
            <input
              id="email"
              type="email"
              formControlName="email"
              placeholder="user@dahlheritagehomes.com"
            />
            @if (inviteForm.controls.email.invalid && inviteForm.controls.email.touched) {
              @if (inviteForm.controls.email.errors?.['required']) {
                <span class="error-text">Email is required.</span>
              } @else if (inviteForm.controls.email.errors?.['email']) {
                <span class="error-text">Please enter a valid email address.</span>
              }
            }
          </div>

          <div class="form-group">
            <label for="role">Role</label>
            <select id="role" formControlName="role">
              <option value="view_only">View only</option>
              <option value="manager">Owner</option>
              <option value="admin">Admin</option>
            </select>
            <p class="role-hint">{{ selectedRoleDescription() }}</p>
          </div>

          <button app-button variant="primary" type="submit" [disabled]="submitting()">
            <ng-icon name="heroEnvelope" size="16" />
            {{ submitting() ? 'Sending…' : 'Send Invite' }}
          </button>
        </form>

        @if (inviteSuccess()) {
          <p class="success-msg">Invite sent successfully!</p>
        }
        @if (inviteError()) {
          <p class="error-msg">{{ inviteError() }}</p>
        }
      </div>
    </div>
  `,
})
export class AdminPage {
  readonly roleOptions: UserRole[] = ['admin', 'manager', 'view_only'];
  readonly roleLabels = ROLE_LABELS;
  readonly roleDescriptions = ROLE_DESCRIPTIONS;
  readonly roleLabel = roleLabel;

  selectedRoleDescription(): string {
    return ROLE_DESCRIPTIONS[this.inviteForm.controls.role.value ?? 'view_only'];
  }

  private readonly adminService = inject(AdminService);
  private readonly authService = inject(AuthenticationService);
  private readonly fb = inject(FormBuilder);

  readonly users = signal<UserRecord[]>([]);
  readonly loadError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly inviteSuccess = signal(false);
  readonly inviteError = signal<string | null>(null);
  readonly currentUserId = signal<string | null>(null);

  readonly inviteForm = this.fb.group({
    firstName: [''],
    lastName: [''],
    email: ['', [Validators.required, Validators.email]],
    role: ['view_only' as UserRole, Validators.required],
  });

  constructor() {
    this.loadUsers();
    this.authService
      .getSession()
      .pipe(map((s) => s?.user?.id ?? null))
      .subscribe((id) => this.currentUserId.set(id));
  }

  private loadUsers(): void {
    this.adminService.getUsers().subscribe({
      next: (users) => this.users.set(users),
      error: (err) => this.loadError.set(err?.message ?? 'Unknown error'),
    });
  }

  invite(): void {
    if (this.inviteForm.invalid) {
      this.inviteForm.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.inviteSuccess.set(false);
    this.inviteError.set(null);

    const { email, role, firstName, lastName } = this.inviteForm.value;
    this.adminService
      .inviteUser(email!, role as UserRole, firstName ?? undefined, lastName ?? undefined)
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.inviteSuccess.set(true);
          this.inviteForm.reset({ firstName: '', lastName: '', email: '', role: 'view_only' });
          this.loadUsers();
        },
        error: (err) => {
          this.submitting.set(false);
          this.inviteError.set(err?.message ?? 'Failed to send invite.');
        },
      });
  }

  deactivate(user: UserRecord): void {
    this.adminService.deactivateUser(user.user_id).subscribe({
      next: () => this.loadUsers(),
    });
  }

  reactivate(user: UserRecord): void {
    this.adminService.reactivateUser(user.user_id).subscribe({
      next: () => this.loadUsers(),
    });
  }
}
