'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { SaveStatus } from '@/components/wizard/SaveStatus';

type Primary = {
  label: string;
  onClick?: () => void;
  /** フォーム送信にする場合は submit と form の id を渡す */
  type?: 'button' | 'submit';
  form?: string;
  disabled?: boolean;
  loading?: boolean;
};

type Props = {
  primary: Primary;
  onBack?: () => void;
  backLabel?: string;
  /** 保存状態の表示。false で非表示、ReactNode で差し替え */
  status?: boolean | React.ReactNode;
  /** 入力カードの内側に置くときは card、カードの外（トップページなど）は page */
  placement?: 'card' | 'page';
  children?: React.ReactNode;
};

/**
 * 主な操作を親指の届く画面下に固定する。
 * position: sticky のため、キーボード表示中も入力欄の上に重ならずに追従する。
 */
export const StepActionBar = ({
  primary,
  onBack,
  backLabel = '戻る',
  status = true,
  placement = 'card',
  children,
}: Props) => {
  const edge = placement === 'card' ? '-mx-4 -mb-4 rounded-b-xl' : '-mx-4';

  return (
    <div
      className={`sticky bottom-0 z-10 mt-10 border-t border-gray-200 bg-white/95 px-4 pt-2 backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))] ${edge}`}
    >
      {status === true ? <SaveStatus /> : status || null}
      {children}
      <div className="mt-2 flex gap-3">
        {onBack ? (
          <div className="w-[30%] min-w-[5.5rem] shrink-0">
            <Button type="button" variant="outline" onClick={onBack}>
              {backLabel}
            </Button>
          </div>
        ) : null}
        <div className="lx-sheen min-w-0 flex-1">
          <Button
            type={primary.type ?? 'button'}
            form={primary.form}
            onClick={primary.onClick}
            disabled={primary.disabled}
            isLoading={primary.loading}
            className="font-bold"
          >
            {primary.label}
          </Button>
        </div>
      </div>
    </div>
  );
};
