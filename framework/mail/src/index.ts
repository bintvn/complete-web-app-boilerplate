import type { DataSource } from 'typeorm';
import { MailEntity } from './entities/index.js';
import MailService from './mail.service.js';
import { BaseModule } from '@complete-web-app-boilerplate/core';

export interface MailModuleOptions {
  appName?: string;
  smtp: {
    /**
     * SMTP Host
     * @type {string | undefined}
     * @default undefined
     */
    host: string | undefined;
    /**
     * SMTP Port
     * @type {number | undefined}
     * @default undefined
     */
    port: number | undefined;
    /**
     * Secure SSL/TLS enabled?
     * @type {boolean}
     * @default false
     */
    secure: boolean;
    /**
     * Sender Email
     * @type {string | undefined}
     * @example noreply@email.com
     * @default undefined
     */
    fromEmail: string | undefined;
    /**
     * Email address or username to login
     * @type {string | undefined}
     * @default undefined
     */
    username: string | undefined;
    /**
     * Your login password
     * @type {string | undefined}
     * @default
     */
    password: string | undefined;
  };
  dataSource: DataSource;
}

export class MailModule extends BaseModule {
  public readonly name = 'mail';
  public service: MailService;
  public readonly entities = { MailEntity };

  constructor(protected readonly options: MailModuleOptions) {
    super();

    this.service = new MailService(
      options.dataSource,
      options.dataSource.getRepository(this.entities.MailEntity),
      options.smtp,
      options.appName
    );
  }
}

export default MailModule;

export { default as MailService } from './mail.service.js';
export * from './entities/index.js';
