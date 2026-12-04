import { Button } from '@complete-web-app-boilerplate/ui/components/button';
import { Input } from '@complete-web-app-boilerplate/ui/components/input';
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
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          disabled={busy}
        />
      </div>
      <div className="grid gap-3">
        <Label htmlFor="confirm-password">Confirm Password</Label>
        <Input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          required
          disabled={busy}
        />
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? 'Processing...' : 'Set New Password'}
      </Button>
    </>
  );
}
