import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { apiRequest } from '@/lib/api';
import { AuthApiError } from '@/lib/auth-error';
import { Logo } from '@/components/logo';
import { AuthVideo } from '@/components/auth-video';
import {
  Card,
  CardContent,
} from '@complete-web-app-boilerplate/ui/components/card';
import Message from '../components/message';
import { EmailStep } from './components/email-step';
import { OtpStep } from './components/otp-step';
import { PasswordStep } from './components/password-step';
import {
  clearProgress,
  readProgress,
  saveProgress,
  type RestoredProgress,
} from './storage';

export default function ForgotPasswordPage() {
  const [progress, setProgress] = useState<RestoredProgress | null>(
    readProgress
  );
  const [email, setEmail] = useState(() => progress?.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    progress?.stage === 'expired'
      ? 'Your reset session expired. Request a new code.'
      : null
  );
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (progress?.stage === 'expired') clearProgress();
  }, [progress]);

  useEffect(() => {
    if (progress?.stage !== 'password') return;
    const expiresAt = Date.parse(progress.expiresAt);
    let timeout: ReturnType<typeof setTimeout>;
    const checkExpiry = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        clearProgress();
        setProgress({ stage: 'expired', email: progress.email });
        setPassword('');
        setConfirmation('');
        setNotice(null);
        setError('Your reset session expired. Request a new code.');
      } else {
        timeout = setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647));
      }
    };
    const onFocus = () => {
      clearTimeout(timeout);
      checkExpiry();
    };
    checkExpiry();
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('focus', onFocus);
    };
  }, [progress]);

  async function requestCode() {
    const address = email.trim();
    await apiRequest.auth.forgotPassword(address);
    const next = { stage: 'otp' as const, email: address };
    setEmail(address);
    setProgress(next);
    saveProgress(next);
    setCode('');
    setNotice('If the email is registered, a reset code will be sent.');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (progress?.stage === 'password' && password !== confirmation) {
      setError('Passwords do not match. Please try again.');
      return;
    }
    setBusy(true);
    try {
      if (!progress || progress.stage === 'expired') {
        await requestCode();
      } else if (progress.stage === 'otp') {
        const proof = await apiRequest.auth.verifyPasswordReset(
          progress.email,
          code
        );
        if (!proof.token || !Number.isFinite(Date.parse(proof.expiresAt))) {
          throw new Error(
            'Invalid reset verification response. Request a new code.'
          );
        }
        const next = {
          stage: 'password' as const,
          email: progress.email,
          ...proof,
        };
        setProgress(next);
        saveProgress(next);
        setCode('');
      } else {
        await apiRequest.auth.resetPassword({
          email: progress.email,
          token: progress.token,
          newPassword: password,
        });
        clearProgress();
        setProgress(null);
        setPassword('');
        setConfirmation('');
        setSuccess(true);
        setNotice('Password reset successfully. You can now sign in.');
      }
    } catch (err) {
      if (
        err instanceof AuthApiError &&
        err.code === 'TOKEN_INVALID' &&
        progress?.stage === 'password'
      ) {
        clearProgress();
        setProgress({ stage: 'expired', email: progress.email });
        setPassword('');
        setConfirmation('');
        setError('Your reset session is no longer valid. Request a new code.');
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Request failed. Please try again.'
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await requestCode();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send code.');
    } finally {
      setBusy(false);
    }
  }

  function changeEmail() {
    clearProgress();
    setProgress(null);
    setEmail('');
    setCode('');
    setError(null);
    setNotice(null);
  }

  return (
    <div className="w-full max-w-sm md:max-w-4xl">
      <Card className="overflow-hidden bg-transparent p-0">
        <CardContent className="grid gap-0 p-0 md:grid-cols-2">
          <form className="bg-card/60 p-6 md:p-8" onSubmit={submit}>
            <div className="flex flex-col gap-6">
              <div className="mb-2 flex justify-center md:hidden">
                <Link to="/" className="flex items-center gap-2 font-medium">
                  <div className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-md">
                    <Logo size={24} />
                  </div>
                  <span className="text-xl">
                    {import.meta.env.VITE_APP_NAME}
                  </span>
                </Link>
              </div>
              <div className="flex flex-col items-center text-center">
                <h1 className="text-2xl font-bold">
                  {progress ? 'Reset Password' : 'Forgot Password?'}
                </h1>
                <p className="text-muted-foreground text-balance">
                  {progress?.stage === 'otp'
                    ? `Enter the code sent to ${progress.email}.`
                    : progress?.stage === 'password'
                      ? 'Choose a new password for your account.'
                      : 'Enter your email address to reset your password.'}
                </p>
              </div>
              {notice && <Message tone="success">{notice}</Message>}
              {error && <Message tone="error">{error}</Message>}
              {!success && (!progress || progress.stage === 'expired') && (
                <EmailStep email={email} setEmail={setEmail} busy={busy} />
              )}
              {!success && progress?.stage === 'otp' && (
                <OtpStep
                  code={code}
                  setCode={setCode}
                  busy={busy}
                  resend={resend}
                  changeEmail={changeEmail}
                />
              )}
              {!success && progress?.stage === 'password' && (
                <PasswordStep
                  password={password}
                  setPassword={setPassword}
                  confirmation={confirmation}
                  setConfirmation={setConfirmation}
                  busy={busy}
                />
              )}
              <Link
                to="/auth/sign-in"
                className="text-center text-sm underline underline-offset-4"
              >
                Back to Sign In
              </Link>
            </div>
          </form>
          <AuthVideo videoUrl="/assets/videos/bg-video.mp4" />
        </CardContent>
      </Card>
    </div>
  );
}
