'use client';

import { apiRequest } from '@/lib/api';
import { InputOTPWithSeparator } from '@/components/InputOTPWithSeparator';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { type AccountCardBaseProps } from './types';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@complete-web-app-boilerplate/ui/components/card';
import {
  Field,
  FieldError,
  FieldLabel,
} from '@complete-web-app-boilerplate/ui/components/field';
import { Input } from '@complete-web-app-boilerplate/ui/components/input';
import { Button } from '@complete-web-app-boilerplate/ui/components/button';
import { Badge } from '@complete-web-app-boilerplate/ui/components/badge';

const emailSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
});
type EmailFormValues = z.infer<typeof emailSchema>;

export function EmailCard({ user, onUserChange }: AccountCardBaseProps) {
  const [busy, setBusy] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const form = useForm<EmailFormValues>({
    resolver: zodResolver(emailSchema),
    mode: 'onSubmit',
    reValidateMode: 'onSubmit',
    defaultValues: { email: '' },
  });

  async function requestCode(email: string) {
    setBusy(true);
    setFeedback(null);
    try {
      await apiRequest.account.changeEmail({ newEmail: email });
      setPendingEmail(email);
      setCode('');
      setFeedback('Verification code sent to your email.');
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : 'Failed to send verification code.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function verifyEmail() {
    if (!pendingEmail || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiRequest.account.verifyChangedEmail({
        newEmail: pendingEmail,
        code,
      });
      onUserChange({ ...user, email: pendingEmail, isEmailVerified: true });
      setPendingEmail(null);
      setCode('');
      form.reset();
      setFeedback('Email verified.');
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : 'Failed to verify email.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Email</CardTitle>
        <CardDescription>
          Manage your email address and email verification.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form
          onSubmit={form.handleSubmit(({ email }) =>
            requestCode(email.trim().toLowerCase())
          )}
          className="space-y-3"
        >
          <Controller
            control={form.control}
            name="email"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="account-email">New Email</FieldLabel>
                <Input
                  id="account-email"
                  type="email"
                  aria-invalid={fieldState.invalid}
                  placeholder="example@email.com"
                  disabled={busy}
                  {...field}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Button type="submit" disabled={busy}>
            Send Verification Code
          </Button>
        </form>

        {feedback && (
          <p className="text-sm text-muted-foreground" role="status">
            {feedback}
          </p>
        )}

        <div className="space-y-3">
          <div className="rounded-md border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium break-all">{user.email}</p>
              <Badge variant={user.isEmailVerified ? 'secondary' : 'outline'}>
                {user.isEmailVerified ? 'Verified' : 'Unverified'}
              </Badge>
            </div>
          </div>
          {pendingEmail && (
            <div className="rounded-md border p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium break-all">{pendingEmail}</p>
                <Badge variant="outline">Unverified</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Enter 6-digit verification code sent to your email.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <InputOTPWithSeparator
                  aria-label="Verification code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  value={code}
                  onChange={setCode}
                  disabled={busy}
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy || !/^\d{6}$/.test(code)}
                  onClick={verifyEmail}
                >
                  Verify
                </Button>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => requestCode(pendingEmail)}
              >
                Resend
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
