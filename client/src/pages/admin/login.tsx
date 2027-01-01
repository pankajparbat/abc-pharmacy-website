import { Link } from 'react-router-dom';
import { loginSchema } from '@shared/schemas.ts';
import { TextField } from '@/components/fields';
import { Logo } from '@/components/site-layout';
import { Button } from '@/components/ui/button';
import { api, useSite } from '@/lib/api';
import { useForm } from '@/lib/form';

export function Login({ onDone }: { onDone: () => void }) {
  const { data: site } = useSite();
  const form = useForm(loginSchema, { email: '', password: '' });
  return (
    <main className="grid min-h-dvh place-items-center bg-surface p-5">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">{site && <Logo url={site.logoUrl} name={site.name} />}</div>
        <form className="space-y-5 rounded-lg border bg-white p-7" noValidate onSubmit={async (e) => { if (await form.submit((body) => api('/auth/login', { method: 'POST', body }), 'Signed in')(e)) onDone(); }}>
          <h1 className="text-xl">Owner sign-in</h1>
          <TextField label="Email" type="email" autoComplete="username" autoFocus field={form.field('email')} />
          <TextField label="Password" type="password" autoComplete="current-password" field={form.field('password')} />
          <Button type="submit" className="h-11 w-full" disabled={form.busy}>{form.busy ? 'Signing in' : 'Sign in'}</Button>
          <p className="text-sm text-muted-foreground">Forgot your password? Ask whoever hosts the website to reset it.</p>
        </form>
        <p className="mt-6 text-center text-sm"><Link to="/" className="text-muted-foreground hover:text-foreground hover:underline">Back to the website</Link></p>
      </div>
    </main>
  );
}
