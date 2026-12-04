import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@complete-web-app-boilerplate/ui/components/button';
import { InputOTPWithSeparator } from '@/components/InputOTPWithSeparator';
import { AuthVideo } from '@/components/auth-video';
import { Logo } from '@/components/logo';
import { Label } from '@complete-web-app-boilerplate/ui/components/label';
import {
  Card,
  CardContent,
} from '@complete-web-app-boilerplate/ui/components/card';
import Message from '../components/message';

export default function EmailVerificationPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { verifyEmail, resendVerification } = useAuth();
  const [email] = useState(params.get('email') ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    location.state?.error ?? null
  );
  const [notice, setNotice] = useState<string | null>(
    location.state?.notice ?? null
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      await verifyEmail(email.trim(), code);

      navigate('/auth/sign-in', {
        replace: true,
        state: { notice: 'Email verified successfully. You can now sign in.' },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verifikasi gagal.');
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      await resendVerification(email.trim());

      setNotice(
        'If email is registered and not verified, code has been resent.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim kode.');
    } finally {
      setBusy(false);
    }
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
                <h1 className="text-2xl font-bold">Email verification</h1>
                <p className="text-muted-foreground text-balance">
                  Enter the six-digit verification code sent to your email.
                </p>
              </div>
              {error && <Message tone="error">{error}</Message>}
              {notice && <Message tone="success">{notice}</Message>}
              <div className="flex flex-col items-center gap-3">
                <Label htmlFor="verify-code" className="text-center">
                  OTP Code
                </Label>
                <InputOTPWithSeparator
                  id="verify-code"
                  containerClassName="justify-center"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  value={code}
                  onChange={setCode}
                  required
                  disabled={busy}
                />
              </div>
              <Button type="submit" disabled={busy || code.length !== 6}>
                Verify
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !email}
                onClick={resend}
              >
                Resend Code
              </Button>
              <Link
                className="text-center text-sm underline underline-offset-4"
                to="/auth/sign-in"
              >
                Back To Sign In
              </Link>
            </div>
          </form>
          <AuthVideo videoUrl="/assets/videos/bg-video.mp4" />
        </CardContent>
      </Card>
    </div>
  );
}
