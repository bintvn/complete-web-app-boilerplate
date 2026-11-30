import type { Repository } from 'typeorm';
import { BaseService } from '../../base.service.js';
import type { AppConfig } from '../../types/app.types.js';
import {
  createTransport,
  type Mail,
  type SMTPSentMessageInfo,
  type SMTPTransportOptions,
} from 'nodemailer';
import { MailStatus, type MailEntity } from './entities/mail.entity.js';
import {
  renderEmail,
  VerificationCodeEmail,
  WelcomeEmail,
} from '@complete-web-app-boilerplate/email-template';

export type SendVerificationMailParams = {
  email: string;
  code: string;
  expiresInMinutes: number;
  purpose?: 'verification' | 'password-reset';
};

export type SendWelcomeMailParams = {
  email: string;
  userName: string;
};

export default class MailService extends BaseService<MailEntity> {
  readonly name = 'mail';
  private readonly transporter: Mail<SMTPSentMessageInfo, SMTPTransportOptions>;

  constructor(
    repository: Repository<MailEntity>,
    private readonly config: AppConfig
  ) {
    super(repository);

    const { host, port, secure, username, password } = this.config.smtp;
    this.transporter = createTransport({
      host,
      port,
      secure,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      ...(!secure && { tls: { rejectUnauthorized: false } }),
      ...(username && password && { auth: { user: username, pass: password } }),
    });
  }

  public async sendWelcomeMail({ email, userName }: SendWelcomeMailParams) {
    const { fromEmail } = this.config.smtp;

    if (!this.isSMTPConfigured()) return false;

    const subject = 'Welcome to the app';
    const text = `Welcome ${userName}!`;
    const html = await renderEmail(WelcomeEmail, {
      appName: 'App',
      userName,
    });
    let sent = false;

    try {
      const result = await this.transporter.sendMail({
        from: fromEmail,
        to: email,
        subject,
        text,
        html,
      });
      sent = result.accepted.length > 0;
    } catch {
      // SMTP errors may contain parts of the original message.
    }

    if (!sent) console.warn('Verification mail SMTP delivery failed');

    try {
      const now = new Date();
      await this.create({
        from: fromEmail,
        to: email,
        subject,
        text,
        html,
        status: sent ? MailStatus.SENT : MailStatus.FAILED,
        sentAt: sent ? now : null,
        failedAt: sent ? null : now,
      });
    } catch {
      console.error('Could not record verification mail delivery metadata');
    }

    return sent;
  }

  /** Sends the verification email and masks its OTP in the stored copy. */
  public async sendVerificationMail({
    email,
    code,
    expiresInMinutes,
    purpose = 'verification',
  }: SendVerificationMailParams): Promise<boolean> {
    const { fromEmail } = this.config.smtp;

    if (!this.isSMTPConfigured()) return false;

    const subject =
      purpose === 'password-reset'
        ? 'Password reset code'
        : 'Mail verification code';
    let sent = false;

    const text = `Your verification code is ${code}. It expires in ${String(expiresInMinutes)} minutes.`;
    const html = await renderEmail(VerificationCodeEmail, {
      validationCode: code,
      expiryMinutes: expiresInMinutes,
      purpose,
    });

    try {
      const result = await this.transporter.sendMail({
        from: fromEmail,
        to: email,
        subject,
        text,
        html,
      });
      sent = result.accepted.length > 0;
    } catch {
      // SMTP errors may contain parts of the original message.
    }

    if (!sent) console.warn('Verification mail SMTP delivery failed');

    try {
      const now = new Date();
      const maskedCode = '******';
      const maskedHtml = await renderEmail(VerificationCodeEmail, {
        validationCode: maskedCode,
        expiryMinutes: expiresInMinutes,
        purpose,
      });
      await this.create({
        from: fromEmail,
        to: email,
        subject,
        text: `Your verification code is ${maskedCode}. It expires in ${String(expiresInMinutes)} minutes.`,
        html: maskedHtml,
        status: sent ? MailStatus.SENT : MailStatus.FAILED,
        sentAt: sent ? now : null,
        failedAt: sent ? null : now,
      });
    } catch {
      console.error('Could not record verification mail delivery metadata');
    }

    return sent;
  }

  private isSMTPConfigured() {
    const { host, port, fromEmail, username, password } = this.config.smtp;
    if (
      !host ||
      !port ||
      !fromEmail ||
      Boolean(username) !== Boolean(password)
    ) {
      console.warn('Verification mail SMTP configuration is incomplete');

      return false;
    }

    return true;
  }
}
