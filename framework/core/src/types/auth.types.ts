import type { JwtPayload } from 'jsonwebtoken';
import type { Request } from 'express';

export interface AccessTokenPayload extends JwtPayload {
  sub: string;
  sid: string;
  email: string;
  roles: string[];
  type: 'access';
}

export type SessionAuthContext = {
  method: 'session';
  accountId: string;
  userId: string;
  sessionId: string;
  roles: string[];
};

export type ApiKeyAuthContext = {
  method: 'api-key';
  accountId: string;
  userId: string;
  apiKeyId: string;
  roles: string[];
};

export type AuthContext = SessionAuthContext | ApiKeyAuthContext;

export interface RefreshTokenPayload extends JwtPayload {
  sub: string;
  sid: string;
  jti: string;
  type: 'refresh';
}

type ParamsDictionary = Request['params'];
type ParsedQs = Request['query'];

export interface AuthenticatedRequest<
  P = ParamsDictionary,
  ResBody = unknown,
  ReqBody = unknown,
  ReqQuery = ParsedQs,
  Locals extends Record<string, unknown> = Record<string, unknown>,
> extends Request<P, ResBody, ReqBody, ReqQuery, Locals> {
  auth?: AuthContext;
}

export interface BearerAuthLocals {
  bearerCredentials?: 'missing' | 'malformed' | 'provided';
}
