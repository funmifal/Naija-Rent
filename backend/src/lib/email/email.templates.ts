export interface PasswordResetTemplateInput {
  recipientName: string;
  resetUrl: string;
  expiresInMinutes?: number;
}

export interface EmailVerificationTemplateInput {
  recipientName: string;
  verificationCode: string;
  verificationUrl: string;
  expiresInMinutes?: number;
}

export interface EmailTemplateOutput {
  subject: string;
  html: string;
  text: string;
}

/**
 * Escapes HTML characters to prevent XSS in email clients.
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Generates responsive HTML and accessible plain-text templates for password reset.
 */
export function generatePasswordResetEmail(input: PasswordResetTemplateInput): EmailTemplateOutput {
  const expiry = input.expiresInMinutes ?? 15;
  const safeName = escapeHtml(input.recipientName || 'Valued User');
  const safeUrl = input.resetUrl; // Clean URL constructed by service
  const subject = 'Reset Your House Rental Password';

  const text = `Hi ${input.recipientName || 'Valued User'},

We received a request to reset the password for your House Rental account.

To reset your password, please open the following link in your browser:
${safeUrl}

IMPORTANT SECURITY NOTICES:
- This password reset link is valid for ${expiry} minutes only and can be used once.
- Never share this link with anyone. House Rental staff will never ask for your reset link or password.
- If you did not request this password reset, please ignore this email. Your password will remain unchanged and your account is secure.

Best regards,
The House Rental Team
https://houserental.ng`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Your House Rental Password</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f5f7; margin: 0; padding: 20px; color: #172b4d; }
    .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
    .header { background: #0052cc; padding: 24px 32px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px; }
    .content { padding: 32px; line-height: 1.6; font-size: 15px; }
    .btn-container { text-align: center; margin: 28px 0; }
    .btn { display: inline-block; background-color: #0052cc; color: #ffffff !important; text-decoration: none; padding: 14px 28px; border-radius: 6px; font-weight: 600; font-size: 15px; }
    .alert-box { background-color: #fff0b3; border-left: 4px solid #ffab00; padding: 14px 18px; margin: 24px 0; border-radius: 4px; font-size: 14px; color: #172b4d; }
    .url-fallback { word-break: break-all; font-size: 12px; color: #6b778c; background: #f4f5f7; padding: 12px; border-radius: 4px; margin-top: 16px; }
    .footer { background: #fafbfc; border-top: 1px solid #ebecf0; padding: 20px 32px; font-size: 13px; color: #6b778c; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>House Rental</h1>
    </div>
    <div class="content">
      <p>Hi <strong>${safeName}</strong>,</p>
      <p>We received a request to reset the password for your House Rental account.</p>
      
      <div class="btn-container">
        <a href="${safeUrl}" class="btn" target="_blank" rel="noopener noreferrer">Reset Password</a>
      </div>

      <div class="alert-box">
        <strong>Security Notice:</strong>
        <ul style="margin: 6px 0 0 0; padding-left: 18px;">
          <li>This link is valid for <strong>${expiry} minutes</strong> only and can be used once.</li>
          <li>Never share this link with anyone.</li>
          <li>If you did not request this reset, you can safely ignore this email. Your password remains unchanged.</li>
        </ul>
      </div>

      <p style="font-size: 13px; color: #6b778c; margin-bottom: 4px;">If the button above does not work, copy and paste this URL into your browser:</p>
      <div class="url-fallback">${safeUrl}</div>
    </div>
    <div class="footer">
      <p style="margin: 0;">&copy; ${new Date().getFullYear()} House Rental. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`;

  return { subject, html, text };
}

/**
 * Generates responsive HTML and plain-text templates for email verification with a unique single-use code.
 */
export function generateEmailVerificationEmail(
  input: EmailVerificationTemplateInput
): EmailTemplateOutput {
  const expiryMinutes = input.expiresInMinutes ?? 15;
  const safeName = escapeHtml(input.recipientName || 'Valued User');
  const safeCode = escapeHtml(input.verificationCode);
  const safeUrl = input.verificationUrl;
  const subject = 'Verify Your House Rental Email';

  const text = `Hi ${input.recipientName || 'Valued User'},

Welcome to House Rental! Verify your email address using either option below:

1) Click this secure verification link (single-use):
${safeUrl}

2) Or enter this 6-digit code in the app:
Verification Code: ${input.verificationCode}

IMPORTANT NOTICES:
- This verification link/code is single-use and expires in ${expiryMinutes} minutes.
- Never share this verification link or code with anyone.
- If you did not create a House Rental account, you can safely ignore this email.

Best regards,
The House Rental Team
https://houserental.ng`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify Your House Rental Email</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #FAF9F6; margin: 0; padding: 20px; color: #26302C; }
    .container { max-width: 580px; margin: 0 auto; background: #FFFFFF; border-radius: 10px; overflow: hidden; border: 1px solid #E2E6E2; box-shadow: 0 2px 8px rgba(38,48,44,0.06); }
    .header { background: #315C4A; padding: 24px 32px; text-align: center; }
    .header h1 { color: #FFFFFF; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px; }
    .content { padding: 32px; line-height: 1.6; font-size: 15px; }
    .code-box { text-align: center; margin: 28px 0; padding: 20px; background-color: #E8F0EB; border: 1px solid #315C4A; border-radius: 10px; }
    .code-label { font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: #315C4A; font-weight: 700; margin-bottom: 8px; }
    .code-value { font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #224033; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .btn-container { text-align: center; margin: 24px 0 12px 0; }
    .btn { display: inline-block; background-color: #315C4A; color: #ffffff !important; text-decoration: none; padding: 14px 24px; border-radius: 8px; font-weight: 700; font-size: 15px; }
    .url-fallback { word-break: break-all; font-size: 12px; color: #68736E; background: #FAF9F6; padding: 10px; border-radius: 6px; margin-top: 10px; border: 1px solid #E2E6E2; }
    .notice-box { background-color: #F4F5F2; border-left: 4px solid #315C4A; padding: 14px 18px; margin: 24px 0; border-radius: 4px; font-size: 14px; color: #26302C; }
    .footer { background: #FAF9F6; border-top: 1px solid #E2E6E2; padding: 20px 32px; font-size: 13px; color: #68736E; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>House Rental</h1>
    </div>
    <div class="content">
      <p>Hi <strong>${safeName}</strong>,</p>
      <p>Thank you for creating a House Rental account. Verify your email to activate full access.</p>

      <div class="btn-container">
        <a href="${safeUrl}" class="btn" target="_blank" rel="noopener noreferrer">Verify Email Address</a>
      </div>
      <p style="font-size: 13px; color: #68736E; margin-bottom: 4px;">If the button does not work, copy and paste this secure link into your browser:</p>
      <div class="url-fallback">${safeUrl}</div>

      <p style="margin-top: 20px; margin-bottom: 8px;">Or enter this 6-digit code in the app:</p>
      <div class="code-box">
        <div class="code-label">Verification Code</div>
        <div class="code-value">${safeCode}</div>
      </div>

      <div class="notice-box">
        <strong>Security Details:</strong>
        <ul style="margin: 6px 0 0 0; padding-left: 18px;">
          <li>This link and code are <strong>single-use</strong> and expire in <strong>${expiryMinutes} minutes</strong>.</li>
          <li>Never share your verification link or code with anyone.</li>
          <li>If you did not create an account, you can safely ignore this message.</li>
        </ul>
      </div>
    </div>
    <div class="footer">
      <p style="margin: 0;">&copy; ${new Date().getFullYear()} House Rental. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`;

  return { subject, html, text };
}
