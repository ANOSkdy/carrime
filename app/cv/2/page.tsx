'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useStepRouter } from '@/lib/navigation/use-step-router';
import { Button } from '@/components/ui/Button';
import { PageIntro } from '@/components/layout/PageIntro';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { BRAND_STORAGE_KEYS, getStorageItemWithLegacyFallback } from '@/lib/storage/branding';
import { loadAiInputs, type AiInputData } from '@/lib/storage/ai-inputs';
import { useAiGeneration } from '@/lib/ai/use-ai-generation';
import { AiErrorNotice } from '@/components/ui/AiErrorNotice';
import { newCorrelationId } from '@/lib/observability/correlation';
import { reportClientFailure, type ClientFailure } from '@/lib/ai/client';
import { loadResumeResource } from '@/lib/storage/resume-resource';
import { saveResume } from '@/lib/storage/resume-save';

export default function CVStep2() {
  const router = useStepRouter();
  const [draft, setDraft] = useState('');
  // 作り直す前の文章（「元に戻す」用）
  const [previousDraft, setPreviousDraft] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [factChecked, setFactChecked] = useState(false);
  const { generate, loading, error: aiError } = useAiGeneration('/api/ai/selfpr');
  const [inputs, setInputs] = useState<AiInputData | null>(null);
  const [pageError, setPageError] = useState<ClientFailure | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [fromAi, setFromAi] = useState(false);
  const edited = useRef(false);
  const autoStarted = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      const loaded = loadAiInputs();
      if (loaded.status === 'ready') {
        setInputs(loaded.inputs);
      } else {
        const failure = { code: 'CLIENT_STORAGE_ERROR', correlationId: newCorrelationId(), retryable: false,
          message: loaded.status === 'missing'
            ? 'このURLではヒアリング入力が見つかりません。入力は別のドメインやブラウザから自動では引き継がれません。前の画面で確認してください。'
            : '保存済みの入力を読み取れませんでした。元のデータは削除していません。前の画面で入力内容とブラウザの保存設定を確認してください。' };
        setPageError(failure);
        reportClientFailure('/api/ai/selfpr', failure);
      }
    });

    try {
      const resumeId = getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.resumeId.current, BRAND_STORAGE_KEYS.resumeId.legacy);
      if (resumeId) {
        loadResumeResource(resumeId, 'selfpr')
          .then((data) => {
            if (controller.signal.aborted) return;
            if (!edited.current && typeof data.resume?.self_pr === 'string') setDraft(data.resume.self_pr);
          })
          .catch(() => {
            if (!controller.signal.aborted) setPageError({ code: 'RESUME_LOAD_FAILED', correlationId: newCorrelationId(), retryable: false,
              message: '保存済みの自己PRを読み込めませんでした。新しく作る前に接続を確認してください。' });
          })
          .finally(() => { if (!controller.signal.aborted) setSavedLoaded(true); });
      } else {
        setSavedLoaded(true);
      }
    } catch {
      setSavedLoaded(true);
    }
    return () => controller.abort();
  }, []);

  const buildPayload = (data: AiInputData) => ({
    strengths: [data.pr_summary, data.occupation ? `希望職種: ${data.occupation}` : ''].filter(Boolean),
    experience: data.episode,
    keywords: data.policy ? `大切にしている価値観: ${data.policy}` : '',
  });

  const generateDraft = async () => {
    if (!inputs) return;
    const before = draft;
    const result = await generate(buildPayload(inputs));
    // 失敗したときは、表示中・編集中の文章をそのまま残す
    if (result !== null) {
      edited.current = true;
      if (before.trim()) setPreviousDraft(before);
      setDraft(result);
      setFromAi(true);
      setFactChecked(false);
      setIsEditing(false);
    }
  };

  // 保存済みの自己PRがなければ、下書きを先に作って表示する
  useEffect(() => {
    if (!savedLoaded || !inputs || autoStarted.current || draft.trim() || pageError) return;
    autoStarted.current = true;
    void generateDraft();
    // generateDraft は inputs と draft から作るため、依存は上の条件で足りる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedLoaded, inputs, draft, pageError]);

  const restorePrevious = () => {
    if (previousDraft === null) return;
    setDraft(previousDraft);
    setPreviousDraft(null);
    setFactChecked(false);
  };

  const onConfirm = async () => {
    const resumeId = getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.resumeId.current, BRAND_STORAGE_KEYS.resumeId.legacy);
    if (!resumeId) {
      setPageError({ code: 'RESUME_ID_MISSING', correlationId: newCorrelationId(), retryable: false,
        message: 'このURLでは履歴書の保存先が見つかりません。入力内容を控え、基本情報の画面で保存先を確認してください。' });
      return;
    }
    setSaving(true);
    try {
      // 本人が確定した文章だけを保存し、PDFに使う
      await saveResume('PATCH', { resume_id: resumeId, self_pr: draft });
      router.push('/cv/3');
    } catch {
      setPageError({ code: 'RESUME_SAVE_FAILED', correlationId: newCorrelationId(), retryable: false,
        message: '自己PRを保存できませんでした。文章は画面に残っています。接続を確認してもう一度「確定して次へ」を押してください。' });
    } finally {
      setSaving(false);
    }
  };

  const hasDraft = draft.trim().length > 0;

  return (
    <div className="lx">
      <PageIntro
        eyebrow="Step 07 — Self PR"
        title="自分の言葉で確認"
        description="内容が実際の経験と合っているか確認し、必要に応じて書き直してください。"
      />

      <AiErrorNotice error={pageError} preservesInput={false} showCorrelationId={pageError?.code === 'CLIENT_STORAGE_ERROR'} />
      <AiErrorNotice error={aiError} onRetry={generateDraft} busy={loading} preservesInput={hasDraft} />

      <div className="space-y-4">
        <section className="rounded-xl border border-gray-200 bg-white p-4" aria-busy={loading}>
          <h3 className="mb-2 text-sm font-semibold text-blue-800">
            {fromAi || !hasDraft ? 'AIが作成した下書き' : '保存済みの自己PR'}
          </h3>
          {loading && !hasDraft ? (
            <p className="inline-flex items-center gap-2 text-sm text-gray-500">
              <span aria-hidden="true" className="lx-breath h-1.5 w-1.5 rounded-full bg-current" />
              回答をもとに下書きを作っています
            </p>
          ) : isEditing ? (
            <textarea
              aria-label="自己PRの文章"
              className="h-64 w-full rounded-md border border-gray-300 p-3 text-base leading-relaxed text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={draft}
              onChange={(event) => { edited.current = true; setDraft(event.target.value); setFactChecked(false); }}
            />
          ) : hasDraft ? (
            <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-gray-800">{draft}</p>
          ) : (
            <p className="text-sm text-gray-500">まだ下書きがありません。AIで作るか、自分で書いてください。</p>
          )}
        </section>

        <Button
          variant="outline"
          onClick={() => setIsEditing((value) => !value)}
          disabled={loading}
          className="justify-between font-semibold"
        >
          {isEditing ? '編集を終えて表示に戻す' : hasDraft ? '文章を編集する' : '自分で書く'}
          <span aria-hidden="true" className="text-gray-400">›</span>
        </Button>
        <Button
          variant="outline"
          onClick={generateDraft}
          disabled={!inputs}
          isLoading={loading}
          className="justify-between font-semibold"
        >
          {hasDraft ? '別の表現で作り直す' : 'AIで下書きを作る'}
          <span aria-hidden="true" className="text-gray-400">›</span>
        </Button>
        {previousDraft !== null && !loading && (
          <button
            type="button"
            onClick={restorePrevious}
            className="min-h-[44px] text-sm font-semibold text-blue-700 underline-offset-4 hover:underline"
          >
            作り直す前の文章に戻す
          </button>
        )}

        <div className="space-y-3 rounded-lg bg-gray-100/70 px-4 py-3">
          <p className="text-xs leading-relaxed text-gray-600">
            役職や人数、売上などの数字、資格など、実際と異なる記載がないか確認してください。AIは事実と違う内容を書くことがあります。
          </p>
          <label className="flex min-h-[44px] items-start gap-3 text-sm text-gray-800">
            <input
              type="checkbox"
              className="mt-1"
              checked={factChecked}
              disabled={!hasDraft || loading}
              onChange={(event) => setFactChecked(event.target.checked)}
            />
            内容が実際の経験と合っていることを確認しました
          </label>
        </div>
      </div>

      <StepActionBar
        onBack={() => router.push('/cv/1')}
        primary={{ label: '確定して次へ', onClick: onConfirm, disabled: !hasDraft || loading || !factChecked, loading: saving }}
      >
        {hasDraft && !factChecked ? (
          <p className="text-center text-xs text-gray-500">内容を確認してチェックを入れると確定できます</p>
        ) : null}
      </StepActionBar>
    </div>
  );
}
