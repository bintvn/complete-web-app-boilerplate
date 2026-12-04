import { createContext } from 'react';
import type {
  AuthMeResponse,
  AuthSessionResponse,
  AuthSignInResponse,
  AuthVerifyLoginResponse,
  AuthSignUpData,
} from '@complete-web-app-boilerplate/sdk';

export type AuthContextValue = {
  user: AuthMeResponse | null;
  updateUser: (user: AuthMeResponse) => void;
  session: AuthSessionResponse | null;
  signIn: (input: {
    email: string;
    password: string;
  }) => Promise<AuthSignInResponse>;
  verifyLogin: (
    challenge: string,
    code: string
  ) => Promise<AuthVerifyLoginResponse>;
  resendLogin: (challenge: string) => Promise<AuthSignInResponse>;
  signUp: (input: NonNullable<AuthSignUpData['body']>) => Promise<void>;
  resendVerification: (email: string) => Promise<void>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<{ success: true }>;
};
export const AuthContext = createContext<AuthContextValue | null>(null);
