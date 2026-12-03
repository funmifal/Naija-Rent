import { Resend } from 'resend';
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

export class ResendEmailService implements IEmailService {
  private resend: Resend;
  private defaultFrom: string;

  constructor(apiKey?: string, fromAddress?: string) {
    const key = apiKey || env.RESEND_API_KEY;
    this.defaultFrom = fromAddress || env.EMAIL_FROM || 'House Rental <noreply@houserental.ng>';

    if (env.NODE_ENV === 'production') {
      if (!key || key === 'dev-resend-key' || key.includes('placeholder')) {
        throw new Error(
          'FATAL EMAIL CONFIGURATION ERROR: Production environment requires a valid RESEND_API_KEY'
        );
      }
    }

    this.resend = new Resend(key || 'dummy_key_for_non_production');
  }

  async sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
    const from = options.from || this.defaultFrom;

    let response;
    try {
      response = await this.resend.emails.send({
        from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });
    } catch (sdkError) {
      throw new Error(
        `Resend email delivery failed: ${sdkError instanceof Error ? sdkError.message : 'Provider communication failure'}`
      );
    }

    const { data, error } = response;

    if (error || !data?.id) {
      throw new Error(
        `Resend email delivery failed: ${error?.message || 'Missing provider message ID confirmation'}`
      );
    }

    return {
      messageId: data.id,
      success: true,
      timestamp: new Date(),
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
