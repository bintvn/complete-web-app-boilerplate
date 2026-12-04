/* eslint-disable @typescript-eslint/no-unused-vars */
import type { UserDTO } from '@/types/dtos';
import type { ApiSuccess } from '@/types/api';
import type { SearchDTO } from '@/types/common';
import { AuthApiError } from '@/lib/auth-error';
import {
  authRequestPasswordReset,
  authVerifyPasswordReset,
  authCompletePasswordReset,
  authChangeEmail,
  authVerifyChangedEmail,
} from '@complete-web-app-boilerplate/sdk';

function check<T>(result: { data?: T; error?: unknown }): T {
  if (result.error || !result.data) throw new AuthApiError(result.error);
  return result.data;
}
const unavailable = async (): Promise<never> => {
  throw new Error('Fitur ini belum tersedia.');
};
export const apiRequest = {
  search: (_query: string): Promise<ApiSuccess<SearchDTO[]>> => unavailable(),
  auth: {
    async forgotPassword(email: string): Promise<void> {
      check(await authRequestPasswordReset({ body: { email } }));
    },
    async verifyPasswordReset(email: string, code: string) {
      return check(await authVerifyPasswordReset({ body: { email, code } }));
    },
    async resetPassword(input: {
      email: string;
      token: string;
      newPassword: string;
    }): Promise<void> {
      check(await authCompletePasswordReset({ body: input }));
    },
  },
  account: {
    me: (): Promise<ApiSuccess<UserDTO>> => unavailable(),
    edit: (_input: { name: string }): Promise<ApiSuccess<UserDTO>> =>
      unavailable(),
    async changeEmail(input: { newEmail: string }): Promise<void> {
      check(await authChangeEmail({ body: input }));
    },
    async verifyChangedEmail(input: {
      newEmail: string;
      code: string;
    }): Promise<void> {
      check(await authVerifyChangedEmail({ body: input }));
    },
    changePassword: (_input: { password: string }): Promise<void> =>
      unavailable(),
    deleteAccount: (): Promise<void> => unavailable(),
  },
};
export type DashboardApiRequestClient = typeof apiRequest;
