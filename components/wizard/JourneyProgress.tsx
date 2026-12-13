import React from 'react';

/** 履歴書（5工程）と職務経歴書（3工程）を通した工程。表示は「全8工程のうち N 工程目」 */
export const JOURNEY_STEPS = [
  '基本情報',
  '就業状況',
  '学歴',
  '職歴',
  '希望条件',
  '自己PRの質問',
  '自己PRの下書き',
  '書類の確認',
] as const;

type Props = {
  /** 1 始まりの通し番号 */
  step: number;
};

export const JourneyProgress = ({ step }: Props) => {
  const total = JOURNEY_STEPS.length;
  const current = Math.min(Math.max(step, 1), total);
  const percent = Math.round((current / total) * 100);
  const label = JOURNEY_STEPS[current - 1];

  return (
    <div className="w-full py-4">
      <p className="mb-2 text-xs font-medium text-gray-700">
        <span className="tabular-nums tracking-[0.04em] text-blue-700">
          全{total}工程のうち {current} 工程目
        </span>
        <span className="ml-2 text-gray-500">{label}</span>
      </p>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-valuetext={`全${total}工程のうち${current}工程目、${label}`}
        className="h-1 w-full overflow-hidden rounded-full bg-gray-200"
      >
        <div
          className="h-full rounded-full bg-blue-600 transition-[width] duration-[var(--motion-duration-reveal)] ease-[var(--motion-ease-out)]"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
};

/** /resume/N と /cv/N のパスから通し番号を返す */
export const journeyStepFromPath = (pathname: string | null | undefined) => {
  const match = pathname?.match(/^\/(resume|cv)\/(\d+)/);
  if (!match) return 1;
  const n = parseInt(match[2], 10);
  return match[1] === 'cv' ? n + 5 : n;
};
