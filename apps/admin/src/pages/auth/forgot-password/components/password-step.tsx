import { PasswordInput } from '@/components/password-input';
import { Button } from '@complete-web-app-boilerplate/ui/components/button';
import { Label } from '@complete-web-app-boilerplate/ui/components/label';

export function PasswordStep({
  password,
  setPassword,
  confirmation,
  setConfirmation,
  busy,
}: {
  password: string;
  setPassword: (value: string) => void;
  confirmation: string;
  setConfirmation: (value: string) => void;
  busy: boolean;
}) {
  return (
    <>
      <div className="grid gap-3">
        <Label htmlFor="password">New Password</Label>
        <PasswordInput
          id="password"
          value={password}
          disabled={busy}
          placeholder="Password"
          minLength={8}
          maxLength={128}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="new-password"
          required
        />
      </div>
      <div className="grid gap-3">
        <Label htmlFor="confirm-password">Confirm Password</Label>
        <PasswordInput
          id="confirm-password"
          value={confirmation}
          disabled={busy}
          placeholder="Password"
          minLength={8}
          maxLength={128}
          onChange={(event) => setConfirmation(event.target.value)}
          autoComplete="new-password"
          required
        />
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? 'Processing...' : 'Set New Password'}
      </Button>
    </>
  );
}
