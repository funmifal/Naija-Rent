export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
  from?: string;
}

export interface SendPasswordResetOptions {
  to: string;
  recipientName: string;
  resetUrl: string;
  expiresInMinutes?: number;
}

export interface SendEmailVerificationOptions {
  to: string;
  recipientName: string;
  verificationCode: string;
  verificationUrl?: string;
  expiresInMinutes?: number;
}

export interface SendEmailResult {
  messageId: string;
  success: boolean;
  timestamp: Date;
}

export interface IEmailService {
  sendEmail(options: SendEmailOptions): Promise<SendEmailResult>;
  sendPasswordResetEmail(options: SendPasswordResetOptions): Promise<SendEmailResult>;
  sendVerificationEmail(options: SendEmailVerificationOptions): Promise<SendEmailResult>;
}
