'use client';

import { Bell, Bot, CalendarDays, Clock, Home, LogOut, MessageSquare, ClipboardList, Wrench, CloudCheck } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Wordmark } from './shared';

const NAV = [
  { href: '/app', label: 'Today', icon: Home, exact: true },
  { href: '/app/jobs', label: 'Jobs', icon: CalendarDays },
  { href: '/app/time', label: 'Time', icon: Clock },
  { href: '/app/assistant', label: 'Assistant', icon: Bot },
  { href: '/app/messages', label: 'Messages', icon: MessageSquare },
];

/**
 * Mobile employee app frame. On phones it fills the screen; on desktop it is shown
 * as a phone-sized column so the POC demonstrates the mobile view.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { me, logout } = useAuth();
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () => api.get<{ count: number }>('/notifications/unread-count').then((r) => alive && setUnread(r.count)).catch(() => undefined);
    void load();
    const t = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [path]);

  return (
    <div className="min-h-dvh bg-[radial-gradient(circle_at_20%_10%,#e3ecd5_0,transparent_45%),radial-gradient(circle_at_90%_80%,#f3e3cc_0,transparent_40%)] bg-sand sm:py-6">
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-background sm:min-h-[calc(100dvh-3rem)] sm:overflow-hidden sm:rounded-[2rem] sm:border sm:shadow-2xl">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b bg-primary px-4 py-3 text-primary-foreground">
          <Link href="/app" className="min-w-0">
            <Wordmark inverted className="text-base" />
          </Link>
          <div className="flex items-center gap-1">
            <span className="mr-1 hidden items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] min-[380px]:inline-flex" title="All data synchronized">
              <CloudCheck className="size-3.5" /> Synced
            </span>
            <Link href="/app/notifications" aria-label="Notifications" className="relative grid size-10 place-items-center rounded-full hover:bg-white/10">
              <Bell className="size-5" />
              {unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-warning px-1 text-[10px] font-bold text-white">{unread}</span>}
            </Link>
            <button onClick={() => setMenu((m) => !m)} aria-label="Menu" className="grid size-10 place-items-center rounded-full bg-white/15 text-sm font-semibold">
              {me?.name
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)}
            </button>
          </div>
          {menu && (
            <div className="absolute right-3 top-14 z-30 w-64 rounded-xl border bg-card p-2 text-foreground shadow-xl">
              <div className="px-2 py-1.5">
                <p className="font-medium">{me?.name}</p>
                <p className="text-xs text-muted-foreground">
                  {me && ROLE_LABEL[me.role]}
                  {me?.team && ` · ${me.team.name}`}
                </p>
              </div>
              <div className="my-1 h-px bg-border" />
              {me?.role === 'TEAM_LEADER' && (
                <MenuLink href="/app/checklist" icon={<ClipboardList className="size-4" />} onClick={() => setMenu(false)}>
                  Loading checklist
                </MenuLink>
              )}
              <MenuLink href="/app/requests" icon={<Wrench className="size-4" />} onClick={() => setMenu(false)}>
                Requests & problems
              </MenuLink>
              <MenuLink href="/app/time/absence" icon={<CalendarDays className="size-4" />} onClick={() => setMenu(false)}>
                Vacation & absence
              </MenuLink>
              <button onClick={logout} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-destructive hover:bg-muted">
                <LogOut className="size-4" /> Log out
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 px-4 pb-28 pt-4" onClick={() => menu && setMenu(false)}>
          {children}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto grid w-full max-w-[430px] grid-cols-5 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:absolute sm:rounded-b-[2rem]">
          {NAV.map((n) => {
            const active = n.exact ? path === n.href : path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} className={cn('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', active ? 'text-primary' : 'text-muted-foreground')}>
                <span className={cn('grid h-7 w-12 place-items-center rounded-full transition', active && 'bg-accent')}>
                  <n.icon className="size-5" />
                </span>
                {n.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

function MenuLink({ href, icon, children, onClick }: { href: string; icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <Link href={href} onClick={onClick} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-muted">
      {icon} {children}
    </Link>
  );
}
