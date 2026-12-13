"use client";

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { DocumentSamples } from '@/components/home/DocumentSamples';
import { TermsText } from '@/components/home/TermsText';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { stagger } from '@/lib/ui/stagger';

const steps = [
  { title: '経歴を入力', body: '基本情報・学歴・職歴を選びながら入力します。' },
  { title: 'AIで下書き', body: '質問に答えると、自己PRの下書きができます。' },
  { title: '確認してPDF保存', body: '内容を確かめてから、スマホに保存します。' },
];

export default function Home() {
  const router = useRouter();
  const [isAgreed, setIsAgreed] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  // 規約を一度でも開いた利用者だけが同意チェックを入力できる
  const [hasOpened, setHasOpened] = useState(false);

  const toggleTerms = () => {
    setIsOpen((prev) => !prev);
    setHasOpened(true);
  };

  const handleStart = () => {
    if (!isAgreed) return;
    router.push('/resume/1');
  };

  return (
    <AppShell title="応募書類を作る">
      <section className="lx space-y-10">
        <div className="lx-reveal space-y-4 pt-6" style={stagger(0)}>
          <p className="lx-eyebrow font-mono text-gray-400">AI Resume Studio</p>
          <h1 className="text-2xl font-bold leading-tight tracking-[0.02em] text-gray-900">
            スマホで経験を選んで、
            <br />
            応募書類に。
          </h1>
          <div aria-hidden="true" className="lx-rule w-16 text-gray-900" style={stagger(1)} />
          <p className="text-[13px] leading-loose tracking-[0.06em] text-gray-600">
            普段の仕事を選ぶと、AIが自己PRの下書きを作ります。履歴書と職務経歴書をスマホだけで作成できます。
          </p>
        </div>

        <div className="lx-reveal space-y-3" style={stagger(2)}>
          <h2 className="text-[13px] font-semibold tracking-[0.12em] text-gray-900">完成する書類の見本</h2>
          <DocumentSamples />
        </div>

        <div className="lx-reveal space-y-3" style={stagger(3)}>
          <h2 className="text-[13px] font-semibold tracking-[0.12em] text-gray-900">短い回答が文章になります</h2>
          <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 text-[13px] leading-relaxed">
            <div>
              <p className="text-xs font-medium text-gray-500">あなたの回答（例）</p>
              <p className="mt-1 text-gray-800">夕方にレジが混んだら応援を頼み、新人に返品の方法を教えました。</p>
            </div>
            <div aria-hidden="true" className="lx-rule-static text-gray-900" />
            <div>
              <p className="text-xs font-medium text-gray-500">AIの下書き（例）</p>
              <p className="mt-1 text-gray-800">
                夕方の混雑状況に応じてレジ応援を依頼し、新人に返品対応の手順を説明しました。
              </p>
            </div>
            <p className="text-xs text-gray-500">下書きはあなたが確認・修正してから書類に使います。</p>
          </div>
        </div>

        <div className="lx-reveal space-y-3" style={stagger(4)}>
          <h2 className="text-[13px] font-semibold tracking-[0.12em] text-gray-900">作成の流れ</h2>
          <ol className="space-y-2">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-3 rounded-lg bg-gray-100/70 px-4 py-3">
                <span className="font-mono text-[11px] tabular-nums tracking-[0.12em] text-gray-400">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-gray-900">{step.title}</span>
                  <span className="block text-xs leading-relaxed text-gray-600">{step.body}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="text-xs leading-relaxed text-gray-500">
            あると便利なもの：学校名・勤務先名と、それぞれの入学・入社した年月。
          </p>
        </div>

        <div className="lx-reveal space-y-3" style={stagger(5)}>
          <h2 className="text-[13px] font-semibold tracking-[0.12em] text-gray-900">ご利用開始の前に</h2>
          <p className="text-[13px] leading-relaxed tracking-[0.04em] text-gray-500">
            運営元は株式会社ROBINSONです。入力内容は書類の作成・保存のためにサーバーへ保存され、文章の作成には国外のAIベンダーを利用します。利用規約に同意いただけない場合、作成を開始できません。
          </p>
          <button
            type="button"
            onClick={toggleTerms}
            aria-expanded={isOpen}
            aria-controls="terms-panel"
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-2 text-left text-sm font-semibold text-gray-900 transition-colors hover:bg-blue-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            利用規約を読む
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
          {isOpen && (
            <div
              id="terms-panel"
              className="lx-expand space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700"
            >
              <TermsText />
            </div>
          )}
          <div className="space-y-2">
            <label
              className={`flex min-h-[44px] items-start gap-3 rounded-lg border border-gray-200 bg-white p-3 text-sm transition-colors duration-300 ${
                hasOpened ? 'cursor-pointer text-gray-700' : 'cursor-not-allowed text-gray-400'
              }`}
            >
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed"
                checked={isAgreed}
                disabled={!hasOpened}
                aria-describedby={hasOpened ? undefined : 'terms-hint'}
                onChange={(event) => setIsAgreed(event.target.checked)}
              />
              <span>利用規約に同意します。内容を確認のうえ、チェックを入れてください。</span>
            </label>
            {!hasOpened && (
              <p id="terms-hint" className="text-xs tracking-[0.04em] text-gray-500">
                利用規約を開いて内容を確認すると、同意にチェックできます。
              </p>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-gray-400">© Acoru inc.</p>

        <StepActionBar
          placement="page"
          status={
            isAgreed ? null : (
              <p className="text-center text-xs text-gray-500">利用規約を開いて同意すると開始できます</p>
            )
          }
          primary={{ label: '同意して作成を始める', onClick: handleStart, disabled: !isAgreed }}
        />
      </section>
    </AppShell>
  );
}
