'use client';

import { BackofficeShell } from '@/components/backoffice-shell';
import { Loading } from '@/components/shared';
import { useSurfaceGuard } from '@/lib/auth';

export default function Layout({ children }: { children: React.ReactNode }) {
  const { ready } = useSurfaceGuard('admin');
  if (!ready) return <Loading />;
  return <BackofficeShell surface="admin">{children}</BackofficeShell>;
}
