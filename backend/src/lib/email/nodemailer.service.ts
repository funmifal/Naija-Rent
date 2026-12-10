import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../logger';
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

export interface NodemailerConfigOptions {
  transporter?: Transporter;
  fromAddress?: string;
}

const PLACEHOLDER_SMTP_VALUES = [
  'your_email@gmail.com',
  'your_gmail_app_password',
  'your_smtp_username',
  'your_smtp_password',
];

function isPlaceholderSmtp(user?: string, pass?: string): boolean {
  const u = (user || '').trim().toLowerCase();
  const p = (pass || '').trim().toLowerCase();
  if (!u || !p) return true;
  return PLACEHOLDER_SMTP_VALUES.includes(u) || PLACEHOLDER_SMTP_VALUES.includes(p);
}

export class NodemailerEmailService implements IEmailService {
  private customTransporter?: Transporter;
  private transporterPromise?: Promise<Transporter>;
  private defaultFrom: string;

  constructor(options?: NodemailerConfigOptions) {
    this.defaultFrom =
      options?.fromAddress || env.EMAIL_FROM || 'House Rental <noreply@houserental.ng>';

    if (options?.transporter) {
      this.customTransporter = options.transporter;
      return;
    }

    const host = env.SMTP_HOST?.trim();
    const user = env.SMTP_USER?.trim();
    const pass = env.SMTP_PASS?.trim();

    if (env.NODE_ENV === 'production' && (!host || isPlaceholderSmtp(user, pass))) {
      throw new Error(
        'FATAL EMAIL CONFIGURATION ERROR: Production Nodemailer requires valid SMTP_HOST, SMTP_USER, and SMTP_PASS'
      );
    }
  }

  private async getTransporter(): Promise<{ transporter: Transporter; isEthereal: boolean }> {
    if (this.customTransporter) {
      return { transporter: this.customTransporter, isEthereal: false };
    }

    const host = env.SMTP_HOST?.trim();
    const user = env.SMTP_USER?.trim();
    const pass = env.SMTP_PASS?.trim();

    // In tests, default to deterministic JSON transport (no network, no real SMTP creds needed).
    if (env.NODE_ENV === 'test') {
      if (!this.transporterPromise) {
        this.transporterPromise = Promise.resolve(nodemailer.createTransport({ jsonTransport: true }));
      }
      return { transporter: await this.transporterPromise, isEthereal: false };
    }

    if (host && !isPlaceholderSmtp(user, pass)) {
      if (!this.transporterPromise) {
        this.transporterPromise = Promise.resolve(
          nodemailer.createTransport({
            host,
            port: env.SMTP_PORT,
            secure: env.SMTP_SECURE === 'true',
            auth: {
              user: user!,
              pass: pass!,
            },
          })
        );
      }
      return { transporter: await this.transporterPromise, isEthereal: false };
    }

    // In local development with placeholder .env credentials, automatically use Ethereal test SMTP if reachable
    if (env.NODE_ENV === 'development') {
      if (!this.transporterPromise) {
        this.transporterPromise = nodemailer
          .createTestAccount()
          .then((testAccount) => {
            logger.info('Initialized Nodemailer Ethereal test inbox for local development', {
              category: 'EMAIL_DEV_ETHEREAL_READY',
              etherealUser: testAccount.user,
            });
            return nodemailer.createTransport({
              host: testAccount.smtp.host,
              port: testAccount.smtp.port,
              secure: testAccount.smtp.secure,
              auth: {
                user: testAccount.user,
                pass: testAccount.pass,
              },
            });
          })
          .catch(() => nodemailer.createTransport({ jsonTransport: true }));
      }
      const resolved = await this.transporterPromise;
      return { transporter: resolved, isEthereal: true };
    }

    if (!this.transporterPromise) {
      this.transporterPromise = Promise.resolve(
        nodemailer.createTransport({ jsonTransport: true })
      );
    }
    return { transporter: await this.transporterPromise, isEthereal: false };
  }

  async sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
    const from = options.from || this.defaultFrom;

    try {
      const { transporter, isEthereal } = await this.getTransporter();
      const info = await transporter.sendMail({
        from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      if (isEthereal) {
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          logger.info('Nodemailer Ethereal verification preview URL generated', {
            category: 'EMAIL_DEV_PREVIEW',
            previewUrl,
          });
        }
      }

      const messageId = info.messageId || `nm_${Date.now()}`;
      return {
        messageId,
        success: true,
        timestamp: new Date(),
      };
    } catch (err) {
      throw new Error(
        `Nodemailer email delivery failed: ${err instanceof Error ? err.message : 'SMTP transport failure'}`
      );
    }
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
