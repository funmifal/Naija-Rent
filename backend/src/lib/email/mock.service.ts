import crypto from 'crypto';
import { env } from '../../config/env';
import {
  IEmailService,
  SendEmailOptions,
  SendPasswordResetOptions,
  SendEmailVerificationOptions,
  SendEmailResult,
} from './email.interface';
import {
  generatePasswordResetEmail,
  generateEmailVerificationEmail,
} from './email.templates';

export interface RecordedEmail extends SendEmailOptions {
  messageId: string;
  timestamp: Date;
}

export class MockEmailService implements IEmailService {
  private sentEmails: RecordedEmail[] = [];
  private failNextSend = false;

  constructor(options?: { allowInProduction?: boolean }) {
    if (env.NODE_ENV === 'production' && !options?.allowInProduction) {
      throw new Error(
        'SECURITY VIOLATION: MockEmailService cannot be instantiated in production environment'
      );
    }
  }

  public setFailNextSend(fail: boolean): void {
    this.failNextSend = fail;
  }

  public getSentEmails(): RecordedEmail[] {
    return [...this.sentEmails];
  }

  public getLastSentEmail(): RecordedEmail | undefined {
    return this.sentEmails[this.sentEmails.length - 1];
  }

  public clear(): void {
    this.sentEmails = [];
    this.failNextSend = false;
  }

  async sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
    if (env.NODE_ENV === 'production') {
      throw new Error('SECURITY VIOLATION: Mock email sending is forbidden in production environment');
    }

    if (this.failNextSend) {
      this.failNextSend = false;
      throw new Error('Simulated email provider network failure');
    }

    const messageId = `mock_${crypto.randomUUID()}`;
    const timestamp = new Date();

    this.sentEmails.push({
      ...options,
      messageId,
      timestamp,
    });

    return {
      messageId,
      success: true,
      timestamp,
    };
  }

  async sendPasswordResetEmail(options: SendPasswordResetOptions): Promise<SendEmailResult> {
    const { subject, html, text } = generatePasswordResetEmail({
      recipientName: options.recipientName,
      resetUrl: options.resetUrl,
      expiresInMinutes: options.expiresInMinutes,
    });

    return this.sendEmail({
      to: options.to,
      subject,
      html,
      text,
    });
  }

  async sendVerificationEmail(options: SendEmailVerificationOptions): Promise<SendEmailResult> {
    const { subject, html, text } = generateEmailVerificationEmail({
      recipientName: options.recipientName,
      verificationCode: options.verificationCode,
      verificationUrl: options.verificationUrl,
      expiresInMinutes: options.expiresInMinutes,
    });

    return this.sendEmail({
      to: options.to,
      subject,
      html,
      text,
    });
  }
}
