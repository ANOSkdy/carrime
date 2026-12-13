'use client';

import React, { useRef, useState } from 'react';

type Kind = 'resume' | 'cv';

const titles: Record<Kind, string> = {
  resume: '履歴書',
  cv: '職務経歴書',
};

const Row = ({ term, children }: { term: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[5.5rem_1fr] gap-2 border-b border-gray-100 py-2 last:border-b-0">
    <dt className="text-gray-500">{term}</dt>
    <dd className="min-w-0 text-gray-900">{children}</dd>
  </div>
);

const ResumeSample = () => (
  <dl className="text-[13px] leading-relaxed">
    <Row term="氏名">見本 花子（みほん はなこ）</Row>
    <Row term="生年月日">1999年6月15日</Row>
    <Row term="学歴">
      2015年4月 サンプル高等学校 入学
      <br />
      2018年3月 サンプル高等学校 卒業
    </Row>
    <Row term="職歴">
      2018年4月 サンプル商店 入社（販売部）
      <br />
      現在に至る
    </Row>
    <Row term="資格">普通自動車第一種運転免許</Row>
  </dl>
);

const CvSample = () => (
  <div className="space-y-4 text-[13px] leading-relaxed text-gray-900">
    <section>
      <h4 className="mb-1 font-semibold">職務要約</h4>
      <p>店舗で接客販売を担当。レジ対応や新人教育にも携わりました。</p>
    </section>
    <section>
      <h4 className="mb-1 font-semibold">職務経歴</h4>
      <p className="text-gray-500">2018年4月〜現在　サンプル商店　販売スタッフ</p>
      <ul className="mt-1 list-disc pl-5">
        <li>接客販売・レジ対応</li>
        <li>新人スタッフへの返品対応の説明</li>
      </ul>
    </section>
    <section>
      <h4 className="mb-1 font-semibold">自己PR</h4>
      <p>
        混雑時には周囲に声をかけ、レジ応援を依頼しました。新人には返品の手順を一つずつ説明し、落ち着いて対応できるよう支えました。
      </p>
    </section>
  </div>
);

/** 個人情報を入力する前に、完成する書類の見本（架空の人物）を確認できる */
export const DocumentSamples = () => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<Kind>('resume');

  const open = (next: Kind) => {
    setKind(next);
    dialogRef.current?.showModal();
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(titles) as Kind[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => open(key)}
            aria-haspopup="dialog"
            className="flex min-h-[112px] flex-col justify-between rounded-xl border border-gray-200 bg-white p-4 text-left shadow-sm transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            <span className="text-sm font-semibold tracking-[0.06em] text-gray-900">{titles[key]}</span>
            <span aria-hidden="true" className="mt-3 block space-y-1.5">
              <span className="block h-1 rounded-full bg-gray-200" />
              <span className="block h-1 rounded-full bg-gray-200" />
              <span className="block h-1 w-2/3 rounded-full bg-gray-200" />
            </span>
            <span className="mt-3 text-xs font-medium text-blue-700">見本を拡大する</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500">見本の人物・会社はすべて架空です。</p>

      <dialog
        ref={dialogRef}
        aria-labelledby="sample-title"
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white p-0 text-gray-900 shadow-xl backdrop:bg-black/40"
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <h3 id="sample-title" className="text-sm font-semibold">
            {titles[kind]}の見本
            <span className="ml-2 text-xs font-medium text-gray-500">架空の人物です</span>
          </h3>
          <form method="dialog">
            <button
              type="submit"
              className="min-h-[44px] rounded-md px-3 text-sm font-medium text-gray-700 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
            >
              閉じる
            </button>
          </form>
        </div>
        <div className="max-h-[70dvh] overflow-y-auto px-4 py-4">
          <p className="mb-3 inline-block rounded border border-gray-300 px-2 py-0.5 text-[11px] tracking-[0.2em] text-gray-500">
            SAMPLE / 見本
          </p>
          {kind === 'resume' ? <ResumeSample /> : <CvSample />}
          <div className="mt-4 flex gap-2">
            {(Object.keys(titles) as Kind[])
              .filter((key) => key !== kind)
              .map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setKind(key)}
                  className="min-h-[44px] flex-1 rounded-md border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  {titles[key]}の見本に切り替える
                </button>
              ))}
          </div>
        </div>
      </dialog>
    </div>
  );
};
