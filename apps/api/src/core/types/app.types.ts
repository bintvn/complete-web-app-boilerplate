import type { CorsOptions } from 'cors';
import type { CoreContainer } from '../bootstrap.js';
import type { AppContainer } from '../../bootstrap.js';
import type { MailModuleOptions } from '../modules/mail/index.js';

export type MainContainer = CoreContainer & AppContainer;
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export interface AppConfig {
  /**
   * Returns true if the app is running in development mode.
   * @type {boolean}
   * @default true
   */
  get isDev(): boolean;
  appName: string;
  server: {
    /**
     * Listening host.
     * @type {string}
     * @default localhost
     */
    host: string;
    /**
     * Listening port.
     * @type {number}
     * @default 3000
     */
    port: number;
    trustedProxies: string[];
  };
  cors?: CorsOptions;
  apiKeyRateLimit: {
    ipMax: number;
    ipWindowMs: number;
    keyMax: number;
    keyWindowMs: number;
    createMax: number;
    createWindowMs: number;
    maxEntries: number;
  };
  auth: {
    /**
     * @type {string}
     * @default admin
     */
    adminRoleSlug: string;
    /**
     * @type {string}
     */
    accessSecret: string;
    /**
     * @type {string}
     */
    refreshSecret: string;
    /**
     * @type {number}
     * @default 3600
     */
    accessExpiresInSeconds: number;
    /**
     * @type {number}
     * @default 604800 // 7 days
     */
    refreshExpiresInSeconds: number;
    /**
     * @type {string}
     * @default api
     */
    issuer: string;
    /**
     * @type {string}
     * @default api
     */
    audience: string;
    signInRateLimit: {
      /** Maximum sign-in requests per IP within the configured window. */
      ipMaxRequests: number;
      /** IP request counting window in milliseconds. */
      ipWindowMs: number;
      /** Maximum failed sign-in attempts per IP and normalized email. */
      ipEmailMaxFailures: number;
      /** Failed attempt counting window in milliseconds. */
      ipEmailWindowMs: number;
      /** Duration of the IP and email restriction in milliseconds. */
      ipEmailBlockMs: number;
    };
    verification: {
      /**
       * HMAC secret for verification codes.
       * @type {string}
       */
      otpSecret: string;
      /**
       * @type {number}
       * @default 10
       */
      codeTtlMinutes: number;
      /**
       * @type {number}
       * @default 5
       */
      maxFailedAttempts: number;
      /**
       * @type {number}
       * @default 60000
       */
      sendCooldownMs: number;
      /**
       * @type {number}
       * @default 3600000
       */
      sendWindowMs: number;
      /**
       * @type {number}
       * @default 5
       */
      maxSendsPerWindow: number;
    };
    cookie: {
      /**
       * Name of the cookie.
       * @type {string}
       * @default auth_token
       */
      name: string;
      /**
       * @type {string}
       */
      secret: string;
      /**
       * @type {number}
       * @default 604800
       */
      expiresInSeconds: number;
    };
  };
  database: {
    /**
     * @type {string}
     * @default main
     */
    name: string;
    /**
     * @type {string}
     * @default localhost
     */
    host: string;
    /**
     * @type {number}
     * @default 3306
     */
    port: number;
    /**
     * @type {string}
     * @default root
     */
    username: string;
    /**
     * @type {string}
     * @default
     */
    password: string;
  };
  redis: {
    /**
     * Enable Redis Client Connection
     * @type {boolean}
     * @default false
     * */
    enable: boolean;
    /**
     * @type {string}
     * @default localhost
     */
    host: string;
    /**
     * @type {number}
     * @default 6379
     */
    port: number;
    /**
     * @type {string | undefined}
     * @default default
     */
    username?: string | undefined;
    /**
     * @type {string | undefined}
     * @default undefined
     */
    password?: string | undefined;
  };
  smtp: MailModuleOptions['smtp'];
}

export type ConfigCallback = (config: AppConfig) => DeepPartial<AppConfig>;
