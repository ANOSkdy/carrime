'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { BRAND_STORAGE_KEYS, getStorageItemWithLegacyFallback } from '@/lib/storage/branding';
import {
  getResumeSaveState,
  hasPendingResumeSave,
  retryPendingResumeSave,
  setResumeSaveState,
  subscribeResumeSaveState,
  type ResumeSaveState,
} from '@/lib/storage/resume-save';

const currentResumeId = () => {
  try {
    return getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.resumeId.current, BRAND_STORAGE_KEYS.resumeId.legacy);
  } catch {
    return null;
  }
};

/**
 * 画面下部の保存表示用。端末に未送信の保存が残っていれば「未送信」とし、
 * 通信が戻ったとき（online イベント）に自動で再送する。
 */
export function useResumeSaveState(): { state: ResumeSaveState; retry: () => void } {
  const state = useSyncExternalStore(subscribeResumeSaveState, getResumeSaveState, () => 'idle' as const);

  const retry = useCallback(() => {
    const resumeId = currentResumeId();
    if (resumeId) void retryPendingResumeSave(resumeId);
  }, []);

  useEffect(() => {
    const resumeId = currentResumeId();
    if (resumeId && hasPendingResumeSave(resumeId) && getResumeSaveState() !== 'saving') {
      setResumeSaveState('unsent');
    }
    const onOnline = () => retry();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [retry]);

  return { state, retry };
}
