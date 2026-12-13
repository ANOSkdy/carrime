'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { JOURNEY_STEPS, JourneyProgress, journeyStepFromPath } from '@/components/wizard/JourneyProgress';

export default function ResumeLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const step = journeyStepFromPath(pathname);

  return (
    <AppShell title={JOURNEY_STEPS[step - 1] ?? '履歴書作成'}>
      <div className="space-y-2">
        <JourneyProgress step={step} />
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          {children}
        </div>
      </div>
    </AppShell>
  );
}
