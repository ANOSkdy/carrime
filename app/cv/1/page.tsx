'use client';

import React, { useEffect, useState } from 'react';
import { useStepRouter } from '@/lib/navigation/use-step-router';
import { Input } from '@/components/form/Input';
import { Textarea } from '@/components/form/Textarea';
import { PageIntro } from '@/components/layout/PageIntro';
import { ChoiceGroup } from '@/components/wizard/ChoiceGroup';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { AiErrorNotice } from '@/components/ui/AiErrorNotice';
import { BRAND_STORAGE_KEYS } from '@/lib/storage/branding';
import { loadAiInputs } from '@/lib/storage/ai-inputs';
import { reportClientFailure, type ClientFailure } from '@/lib/ai/client';
import { newCorrelationId } from '@/lib/observability/correlation';
import {
  HEARING_CATEGORIES,
  NONE,
  SCENES,
  VALUES,
  answersFromLegacy,
  emptyAnswers,
  hasEnoughForDraft,
  loadHearing,
  saveHearing,
  toAiInputs,
  type HearingAnswers,
} from '@/lib/cv/hearing';

const TOTAL = 4;

/** 「当てはまるものがない」を選んだら他の選択を外し、他を選んだら「ない」を外す */
const withNone = (next: string[], previous: string[]) => {
  const addedNone = next.includes(NONE) && !previous.includes(NONE);
  if (addedNone) return [NONE];
  return next.filter((item) => item !== NONE);
};

export default function CVStep1() {
  const router = useStepRouter();
  const [answers, setAnswers] = useState<HearingAnswers>(emptyAnswers);
  const [question, setQuestion] = useState(0);
  const [showExample, setShowExample] = useState(false);
  const [storageError, setStorageError] = useState<ClientFailure | null>(null);
  const [needMore, setNeedMore] = useState(false);

  useEffect(() => {
    let active = true;
    // 前回の回答があれば復元する。旧形式の自由記述は自由入力欄へ引き継ぐ（端末の保存領域はマウント後に読む）
    void Promise.resolve().then(() => {
      if (!active) return;
      const saved = loadHearing();
      if (saved) {
        setAnswers(saved);
        return;
      }
      const legacy = loadAiInputs();
      if (legacy.status === 'ready') setAnswers(answersFromLegacy(legacy.inputs));
    });
    return () => { active = false; };
  }, []);

  const update = (patch: Partial<HearingAnswers>) => {
    setAnswers((current) => {
      const next = { ...current, ...patch };
      try { saveHearing(next); } catch { /* 保存できなくても回答は画面に残す */ }
      return next;
    });
    setNeedMore(false);
  };

  const category = HEARING_CATEGORIES.find((item) => item.value === answers.category) ?? HEARING_CATEGORIES[HEARING_CATEGORIES.length - 1];

  const goTo = (next: number) => {
    setQuestion(next);
    setShowExample(false);
    window.scrollTo({ top: 0 });
  };

  const finish = () => {
    if (!hasEnoughForDraft(answers)) {
      setNeedMore(true);
      return;
    }
    try {
      localStorage.setItem(BRAND_STORAGE_KEYS.aiInputs.current, JSON.stringify(toAiInputs(answers)));
      setStorageError(null);
    } catch {
      const failure = { code: 'CLIENT_STORAGE_ERROR', correlationId: newCorrelationId(), retryable: false,
        message: '入力をブラウザに保存できませんでした。入力内容を控えたうえで、ブラウザの保存設定や空き容量を確認してください。' };
      setStorageError(failure);
      reportClientFailure('/api/ai/selfpr', failure);
      return;
    }
    router.push('/cv/2');
  };

  const onBack = () => (question === 0 ? router.push('/resume/5') : goTo(question - 1));
  const onNext = () => (question === TOTAL - 1 ? finish() : goTo(question + 1));

  return (
    <div className="lx">
      <p className="mb-2 text-xs font-medium tabular-nums text-gray-500" aria-live="polite">
        質問 {question + 1} / {TOTAL}
      </p>

      {question === 0 && (
        <>
          <PageIntro
            eyebrow="Step 06 — Interview"
            title="どの仕事について答えますか？"
            description="いちばん伝えたい仕事を選ぶと、その仕事に合った質問を表示します。"
          />
          <div className="space-y-8">
            <ChoiceGroup
              legend="仕事の種類"
              hideLegend
              options={HEARING_CATEGORIES.map((item) => ({ value: item.value, label: item.label }))}
              value={answers.category}
              onChange={(value) => {
                // 職種を変えたら、前の職種の選択肢は外す（見えない選択を送らないため）
                if (value !== answers.category) update({ category: value, actions: [] });
              }}
            />
            <Input
              label="希望している職種（任意）"
              value={answers.occupation}
              onChange={(event) => update({ occupation: event.target.value })}
              placeholder="例：販売スタッフ、一般事務"
            />
          </div>
        </>
      )}

      {question === 1 && (
        <>
          <PageIntro
            eyebrow="Step 06 — Interview"
            title="仕事で工夫したことは？"
            description={`${category.label}の仕事を思い出し、近いものを選んでください。いくつでも選べます。`}
          />
          <div className="space-y-6">
            <ChoiceGroup
              legend="工夫したこと"
              hideLegend
              layout="list"
              multiple
              options={[...category.actions, NONE].map((item) => ({ value: item, label: item }))}
              value={answers.actions}
              onChange={(next) => update({ actions: withNone(next, answers.actions) })}
            />
            <Textarea
              label="その他・自分で入力する（任意）"
              rows={3}
              value={answers.actionsOther}
              onChange={(event) => update({ actionsOther: event.target.value })}
              placeholder="選択肢にないことを自由に書けます"
              containerClassName="mb-0"
            />
            <p className="rounded-lg bg-gray-100/70 px-4 py-3 text-xs text-gray-600">次の質問で、具体的な場面を振り返ります。</p>
          </div>
        </>
      )}

      {question === 2 && (
        <>
          <PageIntro
            eyebrow="Step 06 — Interview"
            title="それはどんな場面でしたか？"
            description="場面を選び、そのときにしたことを短く書いてください。一言でもかまいません。"
          />
          <div className="space-y-6">
            <ChoiceGroup
              legend="場面"
              multiple
              options={[...SCENES, NONE].map((item) => ({ value: item, label: item }))}
              value={answers.scenes}
              onChange={(next) => update({ scenes: withNone(next, answers.scenes) })}
            />
            <Textarea
              label="そのときにしたこと・工夫したこと"
              rows={4}
              value={answers.episode}
              onChange={(event) => update({ episode: event.target.value })}
              placeholder="例を見てから、自分の言葉で書いてください"
              containerClassName="mb-0"
            />
            <div>
              <button
                type="button"
                onClick={() => setShowExample((value) => !value)}
                aria-expanded={showExample}
                className="min-h-[44px] text-sm font-semibold text-blue-700 underline-offset-4 hover:underline"
              >
                {showExample ? '回答例を閉じる' : '回答例を見る'}
              </button>
              {showExample && (
                <div className="lx-expand rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
                  <p className="text-xs font-medium text-gray-500">回答例（{category.label}・架空）</p>
                  <p className="mt-1">{category.example}</p>
                  <p className="mt-2 text-xs text-gray-500">例文は回答に入りません。数字や役職は、実際にあったことだけを書いてください。</p>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {question === 3 && (
        <>
          <PageIntro
            eyebrow="Step 06 — Interview"
            title="仕事で大切にしていることは？"
            description="近いものを選ぶか、自分の言葉で書いてください。飛ばしてもかまいません。"
          />
          <div className="space-y-6">
            <ChoiceGroup
              legend="大切にしていること"
              hideLegend
              multiple
              options={VALUES.map((item) => ({ value: item, label: item }))}
              value={answers.values}
              onChange={(next) => update({ values: next })}
            />
            <Textarea
              label="理由やエピソード（任意）"
              rows={3}
              value={answers.valuesOther}
              onChange={(event) => update({ valuesOther: event.target.value })}
              containerClassName="mb-0"
            />
          </div>
        </>
      )}

      {needMore && (
        <div role="alert" className="mt-6 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          <p>下書きを作るには、工夫したことを1つ選ぶか、場面の質問でしたことを書いてください。</p>
          <button type="button" onClick={() => goTo(2)} className="min-h-[44px] font-semibold underline underline-offset-2">
            場面の質問に戻る
          </button>
        </div>
      )}
      <AiErrorNotice error={storageError} preservesInput={false} />

      <StepActionBar
        onBack={onBack}
        status={<p className="text-center text-xs text-gray-500">回答はこの端末に保存され、前の質問に戻って直せます</p>}
        primary={{ label: question === TOTAL - 1 ? '下書きを作る' : '次の質問へ', onClick: onNext }}
      />
    </div>
  );
}
