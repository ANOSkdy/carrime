'use client';

import React from 'react';
import { useResumeSaveState } from '@/lib/storage/use-resume-save-state';

/** 保存中・保存済み・未送信を区別して示す。通信断のときに保存済みと表示しない */
export const SaveStatus = () => {
  const { state, retry } = useResumeSaveState();

  return (
    <p
      role="status"
      aria-live="polite"
      className="flex min-h-6 items-center justify-center gap-2 text-center text-[13px] tracking-[0.04em] text-gray-500"
    >
      {state === 'saving' && (
        <>
          <span aria-hidden="true" className="lx-breath h-1.5 w-1.5 rounded-full bg-current" />
          保存中です
        </>
      )}
      {state === 'saved' && <>入力内容を保存しました</>}
      {state === 'unsent' && (
        <>
          <span className="text-red-700">未送信の入力があります</span>
          <button
            type="button"
            onClick={retry}
            className="min-h-[32px] rounded px-2 font-semibold text-blue-700 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
          >
            再送する
          </button>
        </>
      )}
      {state === 'failed' && <span className="text-red-700">保存できませんでした。入力欄の案内を確認してください</span>}
    </p>
  );
};
