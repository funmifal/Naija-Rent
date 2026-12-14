import { ForbiddenError } from './app-error';
import { AuthUserContext } from '../modules/auth/auth.types';

export function isDemoUser(authUser?: Pick<AuthUserContext, 'isDemo'> | null): boolean {
  return authUser?.isDemo === true;
}

export function assertNotDemoUser(authUser: AuthUserContext, message = 'This action is not available in demo mode.'): void {
  if (isDemoUser(authUser)) {
    throw new ForbiddenError(message);
  }
}
