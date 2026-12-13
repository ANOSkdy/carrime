'use client';

import React, { useId, useState } from 'react';

type Props = {
  title: string;
  /** 見出しの横に添える補足（「任意」など） */
  badge?: string;
  /** 閉じているときに右側へ出す要約（「未選択」「販売、接客」など） */
  summary?: string;
  defaultOpen?: boolean;
  /** 親から開閉を制御する場合（エラーのある欄を開くときなど） */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
};

/**
 * 必要なときだけ開く入力欄。閉じても中身はアンマウントしないため、入力値は保持される。
 */
export const Disclosure = ({ title, badge, summary, defaultOpen = false, open, onOpenChange, children }: Props) => {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const isOpen = open ?? innerOpen;
  const panelId = useId();

  const toggle = () => {
    const next = !isOpen;
    setInnerOpen(next);
    onOpenChange?.(next);
  };

  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className="flex min-h-[52px] w-full items-center gap-3 rounded-lg px-4 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
      >
        <span className="min-w-0 flex-1">
          <span className="text-sm font-semibold text-gray-900">{title}</span>
          {badge ? <span className="ml-2 text-xs font-medium text-gray-500">{badge}</span> : null}
        </span>
        {summary && !isOpen ? (
          <span className="max-w-[45%] truncate text-xs text-gray-500">{summary}</span>
        ) : null}
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className={`h-4 w-4 shrink-0 text-gray-500 transition-transform duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] ${isOpen ? 'rotate-180' : ''}`}
        >
          <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div id={panelId} hidden={!isOpen} className={isOpen ? 'lx-expand border-t border-gray-100 px-4 pb-4 pt-4' : undefined}>
        {children}
      </div>
    </div>
  );
};
