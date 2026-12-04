import { Button } from '@complete-web-app-boilerplate/ui/components/button';
import { Input } from '@complete-web-app-boilerplate/ui/components/input';
import { Label } from '@complete-web-app-boilerplate/ui/components/label';

export function EmailStep({
  email,
  setEmail,
  busy,
}: {
  email: string;
  setEmail: (value: string) => void;
  busy: boolean;
}) {
  return (
    <>
      <div className="grid gap-3">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          placeholder="name@email.com"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          disabled={busy}
        />
      </div>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? 'Sending...' : 'Send Reset Code'}
      </Button>
    </>
  );
}
