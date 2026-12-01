import type { JwtPayload } from 'jsonwebtoken';
import { type Request } from 'express';

export interface AccessTokenPayload extends JwtPayload {
  sub: string;
  sid: string;
  email: string;
  roles: string[];
  type: 'access';
}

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
  auth?: AccessTokenPayload;
}

export interface BearerAuthLocals {
  bearerCredentials?: 'missing' | 'malformed' | 'provided';
}
