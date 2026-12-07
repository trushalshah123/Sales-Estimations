'use client';

import { ArrowRight, Building2, ClipboardCheck, HardHat, Loader2, Settings2, Smartphone, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Wordmark } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { homeOf, useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/format';
import type { DemoAccount, Role } from '@/lib/types';

const ROLE_ICON: Record<Role, React.ReactNode> = {
  FIELD_EMPLOYEE: <UserRound className="size-5" />,
  TEAM_LEADER: <HardHat className="size-5" />,
  OFFICE_STAFF: <Building2 className="size-5" />,
  OPERATIONAL_MANAGER: <ClipboardCheck className="size-5" />,
  ADMINISTRATOR: <Settings2 className="size-5" />,
};
const SURFACE_LABEL = { app: 'Mobile app', office: 'GrünERP web', manager: 'GrünERP web', admin: 'GrünERP web' };

export default function LoginPage() {
  const { me, loading, login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    if (!loading && me) router.replace(homeOf(me.surface));
  }, [me, loading, router]);

  useEffect(() => {
    api.get<DemoAccount[]>('/auth/demo-accounts').then(setAccounts).catch(() => toast.error('API not reachable on port 9002'));
  }, []);

  const go = async (e: string, p: string) => {
    setBusy(e);
    try {
      const user = await login(e, p);
      router.replace(homeOf(user.surface));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Login failed');
      setBusy(null);
    }
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-moss/40 blur-3xl" />
        <div className="absolute -bottom-32 left-10 size-96 rounded-full bg-warning/20 blur-3xl" />
        <Wordmark inverted className="relative text-xl" />
        <div className="relative max-w-lg space-y-5">
          <h1 className="text-4xl font-semibold leading-tight">Every field day, from loading checklist to approved work report.</h1>
          <p className="text-primary-foreground/80">
            The employee app for your seven field service teams — daily work schedule, time tracking, work reports, materials, additional work and the GrünERP
            Assistant, connected to GrünERP.
          </p>
          <ul className="grid gap-2 text-sm text-primary-foreground/80">
            <li className="flex items-center gap-2">
              <Smartphone className="size-4" /> Field Employee and Team Leader use the mobile app
            </li>
            <li className="flex items-center gap-2">
              <Building2 className="size-4" /> Office Staff, Operational Manager and Administrator use GrünERP web
            </li>
          </ul>
        </div>
        <p className="relative text-xs text-primary-foreground/60">Proof of concept · demo data · integrations (GrünERP, OpenAI, push, maps) are simulated</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden">
            <Wordmark className="text-lg" />
          </div>
          <div>
            <h2 className="text-2xl font-semibold">Sign in</h2>
            <p className="text-sm text-muted-foreground">Use your GrünERP account, or pick a demo login below.</p>
          </div>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void go(email, password);
            }}
          >
            <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" required />
            <Input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" required />
            <Button type="submit" className="h-11 w-full" disabled={!!busy}>
              {busy === email ? <Loader2 className="size-4 animate-spin" /> : 'Sign in'}
            </Button>
          </form>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Demo logins · password demo1234</p>
            <div className="grid gap-2">
              {accounts.map((a) => (
                <button
                  key={a.email}
                  data-testid={`demo-${a.role}`}
                  onClick={() => void go(a.email, a.password)}
                  disabled={!!busy}
                  className="group flex items-center gap-3 rounded-xl border bg-card p-3 text-left transition hover:border-primary hover:shadow-md disabled:opacity-60"
                >
                  <span className="grid size-10 place-items-center rounded-lg bg-accent text-primary">{ROLE_ICON[a.role]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {ROLE_LABEL[a.role]} <span className="font-normal text-muted-foreground">· {a.name}</span>
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {a.email} · {SURFACE_LABEL[a.surface]}
                    </span>
                  </span>
                  {busy === a.email ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
