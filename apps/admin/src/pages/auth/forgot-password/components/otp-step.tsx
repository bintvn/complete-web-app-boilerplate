import { InputOTPWithSeparator } from '@/components/InputOTPWithSeparator';
import { Button } from '@complete-web-app-boilerplate/ui/components/button';
import { Label } from '@complete-web-app-boilerplate/ui/components/label';

export function OtpStep({
  code,
  setCode,
  busy,
  resend,
  changeEmail,
}: {
  code: string;
  setCode: (value: string) => void;
  busy: boolean;
  resend: () => void;
  changeEmail: () => void;
}) {
  return (
    <>
      <div className="flex flex-col items-center gap-3">
        <Label htmlFor="reset-code" className="text-center">
          Email code
        </Label>
        <InputOTPWithSeparator
          id="reset-code"
          value={code}
          onChange={setCode}
          disabled={busy}
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]*"
        />
      </div>
      <Button type="submit" disabled={busy || code.length !== 6}>
        {busy ? 'Processing...' : 'Submit Code'}
      </Button>
      <Button type="button" variant="outline" disabled={busy} onClick={resend}>
        Resend Code
      </Button>
      <Button
        type="button"
        variant="ghost"
        disabled={busy}
        onClick={changeEmail}
      >
        Use another email
      </Button>
    </>
  );
}
