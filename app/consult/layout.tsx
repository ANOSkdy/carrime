import React from 'react';
import { AppShell } from '@/components/layout/AppShell';

export default function ConsultLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell title="転職相談">
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">{children}</div>
    </AppShell>
  );
}
