import type { DataSource } from 'typeorm';
import { MailEntity } from './entities/mail.entity.js';
import MailService from './mail.service.js';
import BaseModule, { type BaseModuleOptions } from '../../base.module.js';

export interface MailModuleOptions extends BaseModuleOptions {
  smtp: {
    /**
     * @type {string | undefined}
     * @default undefined
     */
    host: string | undefined;
    /**
     * @type {number | undefined}
     * @default undefined
     */
    port: number | undefined;
    /**
     * @type {boolean}
     * @default false
     */
    secure: boolean;
    /**
     * @type {string | undefined}
     * @default undefined
     */
    fromEmail: string | undefined;
    /**
     * @type {string | undefined}
     * @default undefined
     */
    username: string | undefined;
    /**
     * @type {string | undefined}
     * @default
     */
    password: string | undefined;
  };
  appName?: string;
  dataSource: DataSource;
}

export default class MailModule extends BaseModule {
  public readonly name = 'mail';
  public service: MailService;
  public readonly entities = { MailEntity };

  constructor(protected readonly options: MailModuleOptions) {
    super(options);

    this.service = new MailService(
      options.dataSource.getRepository(this.entities.MailEntity),
      options.smtp,
      options.appName ?? 'App'
    );
  }
}
