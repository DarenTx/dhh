import { inject } from '@angular/core';
import { Router, UrlTree } from '@angular/router';
import { map, Observable } from 'rxjs';
import { first } from 'rxjs/operators';
import { AuthenticationService } from '../auth/authentication.service';
import { roleFromSession } from './user-role';

export function managerGuard(): Observable<boolean | UrlTree> {
  const auth = inject(AuthenticationService);
  const router = inject(Router);

  return auth.getSession().pipe(
    first(),
    map((session) => {
      if (!session) return router.createUrlTree(['/login']);
      const role = roleFromSession(session);
      if (role === 'admin' || role === 'manager') return true;
      return router.createUrlTree(['/']);
    }),
  );
}

export function adminGuard(): Observable<boolean | UrlTree> {
  const auth = inject(AuthenticationService);
  const router = inject(Router);

  return auth.getSession().pipe(
    first(),
    map((session) => {
      if (!session) return router.createUrlTree(['/login']);
      const role = roleFromSession(session);
      if (role === 'admin') return true;
      return router.createUrlTree(['/']);
    }),
  );
}
