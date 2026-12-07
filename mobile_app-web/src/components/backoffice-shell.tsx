'use client';

import {
  Bell, Bot, ClipboardCheck, ClipboardList, Clock, FileCheck2, FolderKanban, Gauge, Inbox, LogOut, Menu,
  MessageSquare, Package, PlugZap, ScrollText, ShieldCheck, Users, Wrench, X, type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/format';
import type { Surface } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Wordmark } from './shared';

type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

export const BACKOFFICE_NAV: Record<Exclude<Surface, 'app'>, { title: string; items: NavItem[] }> = {
  office: {
    title: 'Office',
    items: [
      { href: '/office', label: 'Inbox', icon: Inbox, exact: true },
      { href: '/office/work-reports', label: 'Work reports', icon: FileCheck2 },
      { href: '/office/time', label: 'Time approvals', icon: Clock },
      { href: '/office/requests', label: 'Requests & tasks', icon: Package },
      { href: '/office/change-orders', label: 'Change orders', icon: ClipboardCheck },
      { href: '/office/messages', label: 'Messages', icon: MessageSquare },
    ],
  },
  manager: {
    title: 'Operations',
    items: [
      { href: '/manager', label: 'Dashboard', icon: Gauge, exact: true },
      { href: '/manager/checklists', label: 'Loading checklists', icon: ClipboardList },
      { href: '/manager/materials', label: 'Material & equipment', icon: Wrench },
      { href: '/manager/projects', label: 'Projects', icon: FolderKanban },
      { href: '/manager/approvals', label: 'Approvals', icon: ShieldCheck },
    ],
  },
  admin: {
    title: 'Administration',
    items: [
      { href: '/admin', label: 'Employees & teams', icon: Users, exact: true },
      { href: '/admin/ai', label: 'AI settings & usage', icon: Bot },
      { href: '/admin/audit', label: 'Audit log', icon: ScrollText },
      { href: '/admin/integrations', label: 'Integrations', icon: PlugZap },
    ],
  },
};

/** GrünERP web layout for Office Staff, Operational Manager and Administrator. */
export function BackofficeShell({ surface, children }: { surface: Exclude<Surface, 'app'>; children: ReactNode }) {
  const { me, logout } = useAuth();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const nav = BACKOFFICE_NAV[surface];

  useEffect(() => {
    setOpen(false);
    api.get<{ count: number }>('/notifications/unread-count').then((r) => setUnread(r.count)).catch(() => undefined);
  }, [path]);

  const sidebar = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center justify-between px-5">
        <Wordmark inverted />
        <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="size-5" />
        </button>
      </div>
      <p className="px-5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/60">GrünERP · {nav.title}</p>
      <nav className="flex-1 space-y-0.5 px-3">
        {nav.items.map((n) => {
          const active = n.exact ? path === n.href : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition',
                active ? 'bg-sidebar-accent font-medium text-white' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-white',
              )}
            >
              <n.icon className={cn('size-4', active && 'text-sidebar-primary')} />
              {n.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-4 text-sm">
        <p className="font-medium text-white">{me?.name}</p>
        <p className="text-xs text-sidebar-foreground/70">{me && ROLE_LABEL[me.role]}</p>
        <button onClick={logout} className="mt-3 inline-flex items-center gap-2 text-xs text-sidebar-foreground/80 hover:text-white">
          <LogOut className="size-3.5" /> Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-background lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72">{sidebar}</aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b bg-card/90 px-4 backdrop-blur lg:px-8">
        <div className="flex items-center gap-3">
          <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <span className="hidden text-sm text-muted-foreground sm:inline">
            Connected to <span className="font-medium text-foreground">GrünERP</span> · demo data
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="relative grid size-9 place-items-center rounded-full border bg-card" title={`${unread} unread notifications`}>
            <Bell className="size-4" />
            {unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-warning px-1 text-[10px] font-bold text-white">{unread}</span>}
          </span>
          <span className="grid size-9 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {me?.name
              .split(' ')
              .map((p) => p[0])
              .join('')
              .slice(0, 2)}
          </span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8">{children}</main>
    </div>
  );
}
