import { BaseService } from '@complete-web-app-boilerplate/core';
import {
  createTransport,
  type Mail,
  type SMTPSentMessageInfo,
  type SMTPTransportOptions,
} from 'nodemailer';
import { MailStatus } from './entities/mail.entity.js';
import { MailEntity } from './entities/mail.entity.js';
import { Repository } from 'typeorm';
import type { DataSource } from 'typeorm';
import type { MailModuleOptions } from './index.js';
import { createElement, type ComponentType } from 'react';
import { render, type Options } from '@react-email/render';
import WelcomeEmail from './emails/WelcomeEmail.js';
import VerificationCodeEmail from './emails/VerificationCodeEmail.js';
import LoginNotificationEmail from './emails/LoginNotificationEmail.js';
import EmailChangedNotificationEmail from './emails/EmailChangedNotificationEmail.js';
import PasswordChangedNotificationEmail from './emails/PasswordChangedNotificationEmail.js';

export type SendVerificationMailParams = {
  email: string;
  code: string;
  expiresInMinutes: number;
  appName?: string;
  subject?: string;
  title?: string;
  message?: string;
};

export type SendWelcomeMailParams = {
  email: string;
  userName: string;
};

export default class MailService extends BaseService {
  readonly name = 'mail';
  private readonly transporter: Mail<SMTPSentMessageInfo, SMTPTransportOptions>;

  constructor(
    protected readonly dataSource: DataSource,
    private readonly mailRepository: Repository<MailEntity>,
    private readonly config: MailModuleOptions['smtp'],
    private readonly appName = 'App'
  ) {
    super(dataSource);

    const { host, port, secure, username, password } = this.config;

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
    const { fromEmail } = this.config;

    if (!this.isSMTPConfigured()) return false;

    const subject = `Welcome to ${this.appName}`;
    const details = {
      userName,
      appName: this.appName,
      loginUrl: process.env.ADMIN_URL
        ? `${process.env.ADMIN_URL}/auth/sign-in`
        : undefined,
    };
    const [html, text] = await Promise.all([
      this.renderEmail(WelcomeEmail, details),
      this.renderEmail(WelcomeEmail, details, { plainText: true }),
    ]);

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
      await this.withTransaction(async (manager) => {
        const mailRepository = this.resolveRepository(
          this.mailRepository,
          manager
        );

        await mailRepository.save({
          from: fromEmail,
          to: email,
          subject,
          text,
          html,
          status: sent ? MailStatus.SENT : MailStatus.FAILED,
          sentAt: sent ? now : null,
          failedAt: sent ? null : now,
        });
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
    appName = this.appName,
    subject = 'Mail verification code',
    title = 'Verify your email address',
    message = 'Enter the following code to verify your email address.',
  }: SendVerificationMailParams): Promise<boolean> {
    const { fromEmail } = this.config;

    if (!this.isSMTPConfigured()) return false;

    let sent = false;

    const mailProps = {
      appName,
      validationCode: code,
      expiryMinutes: expiresInMinutes,
      subject,
      title,
      message,
    };

    const [html, text] = await Promise.all([
      this.renderEmail(VerificationCodeEmail, mailProps),
      this.renderEmail(VerificationCodeEmail, mailProps, { plainText: true }),
    ]);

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
      const maskedSubject = subject.replaceAll(code, maskedCode);
      const maskedTitle = title.replaceAll(code, maskedCode);
      const maskedMessage = message.replaceAll(code, maskedCode);
      const maskedHtml = await this.renderEmail(VerificationCodeEmail, {
        appName,
        validationCode: maskedCode,
        expiryMinutes: expiresInMinutes,
        subject: maskedSubject,
        title: maskedTitle,
        message: maskedMessage,
      });
      await this.withTransaction(async (manager) => {
        const mailRepository = this.resolveRepository(
          this.mailRepository,
          manager
        );

        await mailRepository.save({
          from: fromEmail,
          to: email,
          subject: maskedSubject,
          text: `${maskedMessage} Code: ${maskedCode}. It expires in ${String(expiresInMinutes)} minutes.`,
          html: maskedHtml,
          status: sent ? MailStatus.SENT : MailStatus.FAILED,
          sentAt: sent ? now : null,
          failedAt: sent ? null : now,
        });
      });
    } catch {
      console.error('Could not record verification mail delivery metadata');
    }

    return sent;
  }

  public async sendLoginNotification(params: {
    email: string;
    loginTime: Date;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<boolean> {
    if (!this.isSMTPConfigured()) return false;
    const subject = 'New sign-in to your account';
    const details = {
      appName: this.appName,
      loginTime: params.loginTime,
      ipAddress: params.ipAddress || 'Unknown',
      userAgent: params.userAgent || 'Unknown',
    };
    const [html, text] = await Promise.all([
      this.renderEmail(LoginNotificationEmail, details),
      this.renderEmail(LoginNotificationEmail, details, { plainText: true }),
    ]);
    let sent = false;
    try {
      const result = await this.transporter.sendMail({
        from: this.config.fromEmail,
        to: params.email,
        subject,
        text,
        html,
      });
      sent = result.accepted.length > 0;
    } catch {
      console.warn('Login notification delivery failed');
    }
    try {
      const now = new Date();
      await this.withTransaction(async (manager) => {
        const mailRepository = this.resolveRepository(
          this.mailRepository,
          manager
        );

        await mailRepository.save({
          from: this.config.fromEmail,
          to: params.email,
          subject,
          text,
          html,
          status: sent ? MailStatus.SENT : MailStatus.FAILED,
          sentAt: sent ? now : null,
          failedAt: sent ? null : now,
        });
      });
    } catch {
      console.error('Could not record login notification delivery');
    }
    return sent;
  }

  public async sendEmailChangedNotification(params: {
    email: string;
    oldEmail: string;
    newEmail: string;
    changedAt: Date;
  }): Promise<boolean> {
    if (!this.isSMTPConfigured()) return false;
    const subject = 'Your account email was changed';
    const props = {
      appName: this.appName,
      oldEmail: params.oldEmail,
      newEmail: params.newEmail,
      changedAt: params.changedAt,
    };
    const [html, text] = await Promise.all([
      this.renderEmail(EmailChangedNotificationEmail, props),
      this.renderEmail(EmailChangedNotificationEmail, props, {
        plainText: true,
      }),
    ]);
    let sent = false;
    try {
      const result = await this.transporter.sendMail({
        from: this.config.fromEmail,
        to: params.email,
        subject,
        text,
        html,
      });
      sent = result.accepted.length > 0;
      if (!sent) console.warn('Email change notification delivery failed');
    } catch {
      console.warn('Email change notification delivery failed');
    }
    try {
      const now = new Date();
      await this.withTransaction(async (manager) => {
        const mailRepository = this.resolveRepository(
          this.mailRepository,
          manager
        );

        await mailRepository.save({
          from: this.config.fromEmail,
          to: params.email,
          subject,
          text,
          html,
          status: sent ? MailStatus.SENT : MailStatus.FAILED,
          sentAt: sent ? now : null,
          failedAt: sent ? null : now,
        });
      });
    } catch {
      console.error('Could not record email change notification delivery');
    }
    return sent;
  }

  public async sendPasswordChangedNotification(params: {
    email: string;
    changedAt: Date;
  }): Promise<boolean> {
    if (!this.isSMTPConfigured()) return false;
    const subject = 'Your account password was changed';
    const props = { appName: this.appName, changedAt: params.changedAt };
    const [html, text] = await Promise.all([
      this.renderEmail(PasswordChangedNotificationEmail, props),
      this.renderEmail(PasswordChangedNotificationEmail, props, {
        plainText: true,
      }),
    ]);
    let sent = false;
    try {
      const result = await this.transporter.sendMail({
        from: this.config.fromEmail,
        to: params.email,
        subject,
        text,
        html,
      });
      sent = result.accepted.length > 0;
      if (!sent) console.warn('Password change notification delivery failed');
    } catch {
      console.warn('Password change notification delivery failed');
    }
    try {
      const now = new Date();
      await this.withTransaction(async (manager) => {
        const mailRepository = this.resolveRepository(
          this.mailRepository,
          manager
        );

        await mailRepository.save({
          from: this.config.fromEmail,
          to: params.email,
          subject,
          text,
          html,
          status: sent ? MailStatus.SENT : MailStatus.FAILED,
          sentAt: sent ? now : null,
          failedAt: sent ? null : now,
        });
      });
    } catch {
      console.error('Could not record password change notification delivery');
    }
    return sent;
  }

  private isSMTPConfigured() {
    const { host, port, fromEmail, username, password } = this.config;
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

  private renderEmail<Props extends object>(
    template: ComponentType<Props>,
    props?: NoInfer<Props>,
    options?: Options
  ): Promise<string> {
    return render(createElement(template, props), options);
  }
}
