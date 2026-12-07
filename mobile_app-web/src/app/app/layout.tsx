'use client';

import { AppShell } from '@/components/app-shell';
import { Loading } from '@/components/shared';
import { useSurfaceGuard } from '@/lib/auth';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { ready } = useSurfaceGuard('app');
  if (!ready) return <Loading />;
  return <AppShell>{children}</AppShell>;
}
