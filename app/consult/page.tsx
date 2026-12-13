'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useStepRouter } from '@/lib/navigation/use-step-router';
import { PageIntro } from '@/components/layout/PageIntro';
import { FormSection } from '@/components/layout/FormSection';
import { ChoiceGroup } from '@/components/wizard/ChoiceGroup';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { BRAND_STORAGE_KEYS, getStorageItemWithLegacyFallback } from '@/lib/storage/branding';
import { loadResumeResource } from '@/lib/storage/resume-resource';
import {
  CONSULT_CONTACT_METHODS,
  CONSULT_DOCUMENTS,
  CONSULT_ENABLED,
  CONSULT_RECIPIENT,
  CONSULT_TIME_SLOTS,
  CONSULT_TOPICS,
} from '@/lib/consult/config';

type Stage = 'select' | 'confirm' | 'done';
type Contact = { email: string; phone: string };

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

const linkClass =
  'flex min-h-[44px] items-center justify-between rounded-lg border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-900 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500';

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-gray-100 py-3 text-sm last:border-b-0">
    <dt className="text-gray-500">{label}</dt>
    <dd className="break-words text-gray-900">{children}</dd>
  </div>
);

export default function ConsultPage() {
  const router = useStepRouter();
  const [stage, setStage] = useState<Stage>('select');
  const [topics, setTopics] = useState<string[]>([]);
  const [contactMethod, setContactMethod] = useState<string | null>(null);
  const [timeSlot, setTimeSlot] = useState<string | null>(null);
  const [documents, setDocuments] = useState<string[]>([...CONSULT_DOCUMENTS]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // undefined: 読み込み前 / null: この端末に書類がない
  const [resumeId, setResumeId] = useState<string | null | undefined>(undefined);
  const [contact, setContact] = useState<Contact | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // 申込IDは画面ごとに1つだけ作る。連打や再送でも同じIDを送るので受付は1件になる
  const [requestId] = useState(() => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : ''));
  const [sending, setSending] = useState(false);
  // 連打で再描画より先に押された場合も、送信は1回にする
  const sendingRef = useRef(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    const id = getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.resumeId.current, BRAND_STORAGE_KEYS.resumeId.legacy);
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setResumeId(id);
      if (!id) return;
      try {
        const { resume } = await loadResumeResource(id, 'profile');
        if (!active) return;
        setContact({
          email: (resume.contactEmail || resume.email || '').trim(),
          phone: (resume.contactPhone || resume.phone_number || '').trim(),
        });
      } catch {
        if (active) setLoadFailed(true);
      }
    });
    return () => { active = false; };
  }, []);

  if (!CONSULT_ENABLED) {
    return (
      <div className="lx space-y-6">
        <PageIntro eyebrow="Consult" title="転職相談" description="現在、転職相談の受付を停止しています。作成した書類はこれまでどおり保存できます。" />
        <Link href="/cv/3" className={linkClass}>書類の画面へ戻る<span aria-hidden="true" className="text-gray-400">›</span></Link>
      </div>
    );
  }

  const selectedContact = contactMethod === 'メール' ? contact?.email : contactMethod === '電話' ? contact?.phone : '';

  const toConfirm = () => {
    const next: Record<string, string> = {};
    if (!topics.length) next.topics = '相談したい内容を1つ以上選んでください。';
    if (!contactMethod) next.contactMethod = '連絡方法を選んでください。';
    if (!timeSlot) next.timeSlot = '連絡してよい時間帯を選んでください。';
    setErrors(next);
    if (Object.keys(next).length) return;
    setSendError(null);
    setStage('confirm');
    window.scrollTo({ top: 0 });
  };

  const submit = async () => {
    if (sendingRef.current || !resumeId || !requestId || !contactMethod || !timeSlot || !selectedContact) return;
    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    try {
      const response = await fetch('/api/consult', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resume_id: resumeId,
          request_id: requestId,
          topics,
          contact_method: contactMethod,
          time_slot: timeSlot,
          documents,
        }),
      });
      if (response.ok) {
        // 受付後は送信中のままにして、完了画面からの再送を防ぐ
        setStage('done');
        window.scrollTo({ top: 0 });
        return;
      }
      const body = await response.json().catch(() => null) as { error?: string } | null;
      setSendError(body?.error || '申込を送信できませんでした。時間をおいてもう一度お試しください。');
    } catch {
      setSendError('通信できませんでした。電波のよい場所で、もう一度「申し込む」を押してください。');
    }
    sendingRef.current = false;
    setSending(false);
  };

  if (stage === 'done') {
    return (
      <div className="lx space-y-6">
        <PageIntro eyebrow="Received" title="申込を受け付けました" description={`${CONSULT_RECIPIENT}から、選んだ方法で連絡します。`} />
        <div className="space-y-2 text-[13px] leading-relaxed text-gray-600">
          <p>連絡までに数日かかることがあります。</p>
          <p>内容の変更や取り消しは、連絡を受けたときに担当者へお伝えください。</p>
        </div>
        <StepActionBar status={false} primary={{ label: 'トップへ戻る', onClick: () => router.push('/') }} />
      </div>
    );
  }

  if (stage === 'confirm') {
    const missingContact = !selectedContact;
    return (
      <div className="lx space-y-6">
        <PageIntro eyebrow="Confirm" title="申込内容の確認" description="「申し込む」を押すまで、申込は送信されません。" />

        <dl className="rounded-lg border border-gray-200 px-4">
          <Row label="共有先">{CONSULT_RECIPIENT}</Row>
          <Row label="相談内容">{topics.join('、')}</Row>
          <Row label="連絡方法">{contactMethod}</Row>
          <Row label="連絡先">{selectedContact || <span className="text-red-700">未登録です</span>}</Row>
          <Row label="時間帯">{timeSlot}</Row>
          <Row label="共有する書類">{documents.length ? documents.join('、') : '共有しない'}</Row>
        </dl>

        {missingContact && (
          <div role="alert" className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p>{contactMethod}の連絡先が登録されていません。基本情報で入力するか、別の連絡方法を選んでください。</p>
            <Link href="/resume/1" className="font-semibold underline underline-offset-4">基本情報を入力する</Link>
          </div>
        )}

        {sendError && <p role="alert" className="text-sm text-red-700">{sendError}</p>}

        <StepActionBar
          status={false}
          onBack={() => { setStage('select'); window.scrollTo({ top: 0 }); }}
          backLabel="選び直す"
          primary={{
            label: sending ? '送信中…' : '申し込む',
            onClick: submit,
            disabled: missingContact || sending || !requestId,
            loading: sending,
          }}
        />
      </div>
    );
  }

  return (
    <div className="lx space-y-8">
      <PageIntro
        eyebrow="Consult"
        title="担当者に相談する"
        description="選んだ内容は、次の確認画面で「申し込む」を押すまで送信されません。"
      />

      {resumeId === null && (
        <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
          <p>この端末に作成中の書類が見つかりません。書類を作成した端末から申し込んでください。</p>
          <Link href="/" className="font-semibold text-blue-700 underline underline-offset-4">トップへ戻る</Link>
        </div>
      )}
      {loadFailed && (
        <p role="alert" className="text-sm text-red-700">連絡先を読み込めませんでした。通信状態を確認して、もう一度開いてください。</p>
      )}

      <div className="space-y-10">
        <FormSection index={0} title="相談したい内容">
          <ChoiceGroup legend="相談したい内容" hideLegend note="複数選べます" multiple layout="list"
            options={toOptions(CONSULT_TOPICS)} value={topics} onChange={setTopics} error={errors.topics} />
        </FormSection>
        <FormSection index={1} title="連絡方法">
          <ChoiceGroup legend="連絡方法" hideLegend layout="chips"
            options={toOptions(CONSULT_CONTACT_METHODS)} value={contactMethod} onChange={setContactMethod} error={errors.contactMethod} />
        </FormSection>
        <FormSection index={2} title="連絡してよい時間帯">
          <ChoiceGroup legend="連絡してよい時間帯" hideLegend layout="chips"
            options={toOptions(CONSULT_TIME_SLOTS)} value={timeSlot} onChange={setTimeSlot} error={errors.timeSlot} />
        </FormSection>
        <FormSection index={3} title="担当者と共有する書類">
          <ChoiceGroup legend="担当者と共有する書類" hideLegend note="共有しない場合は選択を外してください" multiple layout="chips"
            options={toOptions(CONSULT_DOCUMENTS)} value={documents} onChange={setDocuments} />
        </FormSection>
      </div>

      <StepActionBar
        status={false}
        onBack={() => router.push('/cv/3')}
        backLabel="やめる"
        primary={{ label: '確認へ進む', onClick: toConfirm, disabled: !resumeId }}
      />
    </div>
  );
}
