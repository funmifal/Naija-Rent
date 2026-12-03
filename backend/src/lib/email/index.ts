import { env } from '../../config/env';
import { IEmailService } from './email.interface';
import { MockEmailService } from './mock.service';
import { ResendEmailService } from './resend.service';
import { NodemailerEmailService } from './nodemailer.service';

export * from './email.interface';
export * from './email.templates';
export * from './mock.service';
export * from './resend.service';
export * from './nodemailer.service';

/**
 * Creates an email service instance matching the current environment configuration.
 * - Uses NodemailerEmailService when EMAIL_PROVIDER is 'nodemailer' or SMTP credentials are present in dev.
 * - Uses ResendEmailService when EMAIL_PROVIDER is 'resend' or as production fallback.
 * - Uses MockEmailService in test/development when no external transport is configured.
 */
export function createEmailService(): IEmailService {
  if (env.NODE_ENV === 'test') {
    return new MockEmailService();
  }

  if (env.EMAIL_PROVIDER === 'nodemailer') {
    return new NodemailerEmailService();
  }

  if (env.NODE_ENV === 'production') {
    return new ResendEmailService();
  }

  if (env.EMAIL_PROVIDER === 'resend') {
    return new ResendEmailService();
  }

  if (env.NODE_ENV === 'development' && env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    return new NodemailerEmailService();
  }

  return new MockEmailService();
}

let activeEmailService: IEmailService = createEmailService();

/**
 * Global application-wide email service.
 * Dispatches to the active email service implementation.
 */
export const emailService: IEmailService = {
  sendEmail: (options) => activeEmailService.sendEmail(options),
  sendPasswordResetEmail: (options) => activeEmailService.sendPasswordResetEmail(options),
  sendVerificationEmail: (options) => activeEmailService.sendVerificationEmail(options),
};

/**
 * Retrieves the underlying active email service instance.
 * Useful for automated tests to inspect or manipulate mock state.
 */
export function getActiveEmailService(): IEmailService {
  return activeEmailService;
}

/**
 * Replaces the active email service instance (permitted in development/test only).
 */
export function setEmailService(service: IEmailService): void {
  if (env.NODE_ENV === 'production') {
    throw new Error('SECURITY VIOLATION: Cannot swap emailService in production environment');
  }
  activeEmailService = service;
}
