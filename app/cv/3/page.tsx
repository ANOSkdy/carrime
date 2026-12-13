'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useStepRouter } from '@/lib/navigation/use-step-router';
import { Button } from '@/components/ui/Button';
import { PageIntro } from '@/components/layout/PageIntro';
import { FormSection } from '@/components/layout/FormSection';
import { Disclosure } from '@/components/wizard/Disclosure';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { BRAND_STORAGE_KEYS, getStorageItemWithLegacyFallback } from '@/lib/storage/branding';
import { useAiGeneration } from '@/lib/ai/use-ai-generation';
import { AiErrorNotice } from '@/components/ui/AiErrorNotice';
import { newCorrelationId } from '@/lib/observability/correlation';
import { reportClientFailure, type AiRoute, type ClientFailure } from '@/lib/ai/client';
import { loadResumeResource, mutateResumeResource } from '@/lib/storage/resume-resource';
import { saveResume } from '@/lib/storage/resume-save';
import { compressProfilePhoto } from '@/lib/cv/profile-photo';
import { CONSULT_ENABLED } from '@/lib/consult/config';

type Stage = 'review' | 'done';
type Preview = 'cv' | 'resume';

const ym = (year?: number | null, month?: number | null) => (year ? `${year}年${month ? `${month}月` : ''}` : '');

const fixLinkClass =
  'flex min-h-[44px] items-center justify-between rounded-lg border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-900 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500';

const PreviewBlock = ({ title, children, empty }: { title: string; children?: React.ReactNode; empty?: boolean }) => (
  <section className="space-y-1">
    <h4 className="text-sm font-semibold text-gray-900">{title}</h4>
    {empty ? <p className="text-sm text-red-700">未入力です</p> : <div className="text-sm leading-relaxed text-gray-700">{children}</div>}
  </section>
);

export default function CVStep3() {
  const router = useStepRouter();
  const [stage, setStage] = useState<Stage>('review');
  const [preview, setPreview] = useState<Preview>('cv');
  const [summary, setSummary] = useState('');
  const [transferableSkills, setTransferableSkills] = useState('');
   
  const [fullData, setFullData] = useState<any>(null);
  const summaryAI = useAiGeneration('/api/ai/summary');
  const experienceAI = useAiGeneration('/api/ai/experience');
  const [aiInputError, setAiInputError] = useState<ClientFailure | null>(null);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // 保存した時刻。PDFのURLに付けて、端末やブラウザに残った古いPDFを開かないようにする
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resumeIdOf = () => getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.resumeId.current, BRAND_STORAGE_KEYS.resumeId.legacy);

  useEffect(() => {
    const resumeId = resumeIdOf();
    if (!resumeId) return;

    loadResumeResource(resumeId, 'bundle')
      .then((data) => {
        setFullData(data);
        setSummary(data.resume?.summary || '');
        setTransferableSkills(data.resume?.transferable_skills || '');
        if (data.resume && typeof data.resume.profilePhotoUrl === 'string') {
          setProfilePhotoUrl(data.resume.profilePhotoUrl || null);
        }
      })
      .catch(() => setAiInputError({ code: 'RESUME_LOAD_FAILED', correlationId: newCorrelationId(), retryable: false,
        message: '保存済みのデータを読み込めませんでした。接続を確認して画面を開き直してください。' }));
  }, []);

  const handleProfilePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) {
      setUploadMessage({ type: 'error', text: '画像ファイルが選択されていません' });
      return;
    }

    const resumeId = fullData?.resume?.id || resumeIdOf();
    if (!resumeId) {
      setUploadMessage({ type: 'error', text: '履歴書IDが見つかりませんでした' });
      return;
    }

    setUploadingPhoto(true);
    setUploadMessage(null);

    try {
      const uploadFile = await compressProfilePhoto(selectedFile);
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('resumeId', resumeId);

      const cacheId = fullData?.resume?.resume_id || resumeId;
      const res = await mutateResumeResource(cacheId, '/api/data/resume/profile-photo', {
        method: 'POST',
        body: formData,
      }, { allowErrorResponse: true });

      const json = await res.json();

      if (res.ok && json.ok) {
        const newUrl = json.profilePhotoUrl || null;
        setProfilePhotoUrl(newUrl);
         
        setFullData((prev: any) => (prev ? { ...prev, resume: { ...prev.resume, profilePhotoUrl: newUrl } } : prev));
        setUploadMessage({ type: 'success', text: 'プロフィール画像を更新しました' });
        router.refresh();
      } else {
        if (json?.error === 'FILE_TOO_LARGE') throw new Error('IMAGE_STILL_TOO_LARGE');
        throw new Error(json.error || 'Upload failed');
      }
    } catch (error) {
      console.error('Profile photo upload failed:', error);
      if (error instanceof Error && error.message === 'IMAGE_STILL_TOO_LARGE') {
        setUploadMessage({ type: 'error', text: '画像サイズが大きすぎます。別の写真を選ぶか、トリミングして再度お試しください。' });
      } else if (error instanceof Error && error.message === 'INVALID_IMAGE_TYPE') {
        setUploadMessage({ type: 'error', text: '画像ファイル（JPEG / PNG など）を選択してください。' });
      } else {
        setUploadMessage({ type: 'error', text: 'プロフィール画像のアップロードに失敗しました。しばらくしてから再度お試しください。' });
      }
    } finally {
      setUploadingPhoto(false);
      event.target.value = '';
    }
  };

  const buildCareerText = () => {
    if (!fullData || !fullData.works || fullData.works.length === 0) return '';
     
    return fullData.works.map((w: any, index: number) => {
      const year = w.start_year || w.Year || '';
      const month = w.start_month || w.Month || '';
      const company = w.company_name || w.Name || w.Company || w.Title || '会社名不明';
      const desc = w.description || w.Description || w.Notes || '';
      return `【${index + 1}社目】${year}年${month}月入社 ${company} ${desc}`;
    }).join('\n');
  };

  const showInputError = (route: AiRoute, message: string) => {
    const failure = { code: 'INVALID_INPUT', correlationId: newCorrelationId(), retryable: false, message };
    setAiInputError(failure);
    reportClientFailure(route, failure);
  };

  const generateSummary = async () => {
    setAiInputError(null);
    if (!fullData?.works?.length) {
      showInputError('/api/ai/summary', '職歴データが0件です。職歴の画面でデータを追加してください。');
      return;
    }
    const careerText = buildCareerText();
    if (careerText.replace(/\s/g, '').length < 10) {
      showInputError('/api/ai/summary', '職歴の内容が不足しています。職歴の入力を確認してください。');
      return;
    }
    const result = await summaryAI.generate({ career_text: careerText });
    if (result !== null) setSummary(result);
  };

  const generateExperienceKnowledge = async () => {
    setAiInputError(null);
    if (!fullData?.works?.length) {
      showInputError('/api/ai/experience', '職歴データが0件です。職歴の画面でデータを追加してください。');
      return;
    }
    const careerText = buildCareerText();
    if (careerText.replace(/\s/g, '').length < 10) {
      showInputError('/api/ai/experience', '職務内容が空のため生成できません。職歴を確認してください。');
      return;
    }
    const result = await experienceAI.generate({ experience_text: careerText });
    if (result !== null) setTransferableSkills(result);
  };

  /** 最新の内容を保存してから出力する。保存に失敗したら古いPDFを案内しない */
  const onSaveAndOutput = async () => {
    const resumeId = resumeIdOf();
    if (!resumeId) {
      setSaveError('このURLでは履歴書の保存先が見つかりません。基本情報の画面から作成し直してください。');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await saveResume('PATCH', { resume_id: resumeId, summary, transferable_skills: transferableSkills });
       
      setFullData((prev: any) => (prev ? { ...prev, resume: { ...prev.resume, summary, transferable_skills: transferableSkills } } : prev));
      setSavedAt(Date.now());
      setStage('done');
      window.scrollTo({ top: 0 });
    } catch {
      setSavedAt(null);
      setSaveError('保存できなかったため、PDFは作成していません。入力内容は画面に残っています。接続を確認して、もう一度保存してください。');
    } finally {
      setSaving(false);
    }
  };

  const resume = fullData?.resume;
  const resumeId = resume?.resume_id || resume?.id;
  const busy = summaryAI.loading || experienceAI.loading;

  if (stage === 'done' && resumeId && savedAt) {
    const version = `&v=${savedAt}`;
    const resumeHref = `/api/pdf/jis-resume?resumeId=${encodeURIComponent(resumeId)}${profilePhotoUrl ? '&showProfilePhoto=true' : ''}${version}`;
    const cvHref = `/api/pdf/job-history?resumeId=${encodeURIComponent(resumeId)}${version}`;
    const docLinkClass =
      'flex min-h-[56px] items-center justify-between rounded-lg border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-900 shadow-sm hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500';

    return (
      <div className="lx">
        <PageIntro eyebrow="Complete" title="書類ができました" description="必要な書類を選んで、スマホに保存できます。" />

        <div className="space-y-3">
          <a href={resumeHref} target="_blank" rel="noopener noreferrer" className={docLinkClass}>
            <span>履歴書を保存<span className="ml-3 text-xs font-medium text-gray-500">PDF・JIS規格</span></span>
            <span aria-hidden="true" className="text-gray-400">›</span>
          </a>
          <a href={cvHref} target="_blank" rel="noopener noreferrer" className={docLinkClass}>
            <span>職務経歴書を保存<span className="ml-3 text-xs font-medium text-gray-500">PDF</span></span>
            <span aria-hidden="true" className="text-gray-400">›</span>
          </a>
          <Disclosure title="スマホでの保存方法">
            <div className="space-y-3 text-sm leading-relaxed text-gray-700">
              <div>
                <p className="font-semibold text-gray-900">iPhone（Safari）</p>
                <p>PDFが開いたら、画面下の共有ボタンを押し、「&quot;ファイル&quot;に保存」を選びます。</p>
              </div>
              <div>
                <p className="font-semibold text-gray-900">Android（Chrome）</p>
                <p>PDFが開いたら、右上のメニュー（︙）から「ダウンロード」を選びます。保存したPDFはChromeの「ダウンロード」から開けます。</p>
              </div>
              <p className="text-xs text-gray-500">保存したPDFを開き、最新の内容になっているか確認してください。</p>
            </div>
          </Disclosure>
          <button
            type="button"
            onClick={() => { setStage('review'); window.scrollTo({ top: 0 }); }}
            className="min-h-[44px] text-sm font-semibold text-blue-700 underline-offset-4 hover:underline"
          >
            内容を修正する
          </button>
        </div>

        {CONSULT_ENABLED && (
          <section className="mt-10 space-y-3 border-t border-gray-200 pt-8">
            <h3 className="text-sm font-semibold text-gray-900">
              担当者に相談したい方へ<span className="ml-2 text-xs font-medium text-gray-500">任意</span>
            </h3>
            <p className="text-[13px] leading-relaxed text-gray-600">
              書類の添削や転職について相談できます。申し込まなくても書類は保存できます。書類を保存しただけでは相談は始まりません。
            </p>
            <Link href="/consult" className={fixLinkClass}>
              相談内容を選ぶ
              <span aria-hidden="true" className="text-gray-400">›</span>
            </Link>
          </section>
        )}

        <StepActionBar status={false} primary={{ label: 'トップへ戻る', onClick: () => router.push('/') }} />
      </div>
    );
  }

  const works = Array.isArray(fullData?.works) ? fullData.works : [];
  const educations = Array.isArray(fullData?.educations) ? fullData.educations : [];
  const missing = [
    !resume?.self_pr?.trim() && { label: '自己PR', href: '/cv/2' },
    !works.length && { label: '職歴', href: '/resume/4' },
    !educations.length && { label: '学歴', href: '/resume/3' },
  ].filter(Boolean) as { label: string; href: string }[];

  return (
    <div className="lx">
      <PageIntro
        eyebrow="Step 08 — Review"
        title="書類を確認"
        description="仕上がりを確認し、最新の内容を保存してからPDFを作成します。"
      />

      <AiErrorNotice error={aiInputError} />

      <div className="space-y-12">
        <FormSection index={0} title="職務要約と活かせる経験">
          <div className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <label htmlFor="summary" className="text-sm font-medium text-gray-700">職務要約</label>
              <div className="w-36 shrink-0">
                <Button size="sm" variant="outline" onClick={generateSummary} isLoading={summaryAI.loading} disabled={busy}>
                  AIで下書き
                </Button>
              </div>
            </div>
            <textarea
              id="summary"
              className="h-32 w-full rounded-md border border-gray-300 p-3 text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="例：店舗で接客販売を担当。レジ対応や新人教育にも携わりました。"
            />
            <AiErrorNotice error={summaryAI.error} onRetry={generateSummary} busy={summaryAI.loading} />
          </div>
          <div className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <label htmlFor="skills" className="text-sm font-medium text-gray-700">活かせる経験・知識（任意）</label>
              <div className="w-36 shrink-0">
                <Button size="sm" variant="outline" onClick={generateExperienceKnowledge} isLoading={experienceAI.loading} disabled={busy}>
                  AIで下書き
                </Button>
              </div>
            </div>
            <textarea
              id="skills"
              className="h-32 w-full rounded-md border border-gray-300 p-3 text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={transferableSkills}
              onChange={(e) => setTransferableSkills(e.target.value)}
              placeholder={'- 接客で身につけた丁寧な対応\n- 新人教育の経験'}
            />
            <AiErrorNotice error={experienceAI.error} onRetry={generateExperienceKnowledge} busy={experienceAI.loading} />
            <p className="text-xs text-gray-500">AIの下書きは、実際の経験と合っているか確認してから保存してください。</p>
          </div>
        </FormSection>

        <FormSection index={1} title="仕上がりの確認">
          <div className="flex gap-2" role="group" aria-label="表示する書類">
            {(['cv', 'resume'] as Preview[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={preview === key}
                onClick={() => setPreview(key)}
                className={`min-h-[44px] flex-1 rounded-lg border px-3 text-sm font-semibold transition-colors ${
                  preview === key ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {key === 'cv' ? '職務経歴書' : '履歴書'}
              </button>
            ))}
          </div>

          {!fullData ? (
            <p className="text-sm text-gray-500">データを読み込み中...</p>
          ) : (
            <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
              {preview === 'cv' ? (
                <>
                  <PreviewBlock title="職務要約" empty={!summary.trim()}>
                    <p className="whitespace-pre-wrap">{summary}</p>
                  </PreviewBlock>
                  <PreviewBlock title="職務経歴" empty={!works.length}>
                    <ul className="space-y-2">
                      { }
                      {works.map((work: any) => (
                        <li key={work.id}>
                          <p className="font-medium text-gray-900">{work.company_name}</p>
                          <p className="text-xs text-gray-500">
                            {ym(work.start_year, work.start_month)} 〜 {work.is_current ? '現在' : ym(work.end_year, work.end_month)}
                          </p>
                          {work.description && <p className="mt-1 whitespace-pre-wrap">{work.description}</p>}
                        </li>
                      ))}
                    </ul>
                  </PreviewBlock>
                  {transferableSkills.trim() && (
                    <PreviewBlock title="活かせる経験・知識">
                      <p className="whitespace-pre-wrap">{transferableSkills}</p>
                    </PreviewBlock>
                  )}
                  <PreviewBlock title="自己PR" empty={!resume?.self_pr?.trim()}>
                    <p className="whitespace-pre-wrap">{resume?.self_pr}</p>
                  </PreviewBlock>
                </>
              ) : (
                <>
                  <PreviewBlock title="氏名">
                    {resume?.last_name_kanji} {resume?.first_name_kanji}
                  </PreviewBlock>
                  <PreviewBlock title="生年月日">
                    {resume?.dob_year}年{resume?.dob_month}月{resume?.dob_day}日
                  </PreviewBlock>
                  <PreviewBlock title="学歴" empty={!educations.length}>
                    <ul className="space-y-1">
                      { }
                      {educations.map((edu: any) => (
                        <li key={edu.id}>{ym(edu.start_year, edu.start_month)} {edu.school_name}</li>
                      ))}
                    </ul>
                  </PreviewBlock>
                  <PreviewBlock title="職歴" empty={!works.length}>
                    <ul className="space-y-1">
                      { }
                      {works.map((work: any) => (
                        <li key={work.id}>{ym(work.start_year, work.start_month)} {work.company_name}</li>
                      ))}
                    </ul>
                  </PreviewBlock>
                  {Array.isArray(resume?.licenses_qualifications) && resume.licenses_qualifications.length > 0 && (
                    <PreviewBlock title="資格・免許">{resume.licenses_qualifications.join('、')}</PreviewBlock>
                  )}
                </>
              )}
            </div>
          )}

          {fullData && missing.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              <p className="font-semibold">未入力の項目があります</p>
              <ul className="mt-1">
                {missing.map((item) => (
                  <li key={item.label}>
                    <Link href={item.href} className="inline-flex min-h-[44px] items-center underline underline-offset-2">
                      {item.label}を入力する
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Disclosure title="内容を修正する">
            <div className="space-y-2">
              {[
                { label: '基本情報・住所', href: '/resume/1' },
                { label: '学歴', href: '/resume/3' },
                { label: '職歴・担当業務', href: '/resume/4' },
                { label: '希望条件・資格', href: '/resume/5' },
                { label: '自己PR', href: '/cv/2' },
              ].map((item) => (
                <Link key={item.href} href={item.href} className={fixLinkClass}>
                  {item.label}
                  <span aria-hidden="true" className="text-gray-400">›</span>
                </Link>
              ))}
              <p className="text-xs text-gray-500">修正したら、この画面に戻って「PDFを保存」を押してください。</p>
            </div>
          </Disclosure>
        </FormSection>

        <FormSection index={2} title="プロフィール写真（任意）">
          <div className="flex items-center gap-4">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 text-xs text-gray-500">
              {profilePhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profilePhotoUrl} alt="プロフィール写真" className="h-full w-full object-cover" />
              ) : (
                <span className="text-center leading-tight">写真なし</span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs text-gray-500">スマホで撮影した写真をそのままアップロードできます。履歴書に表示されます。</p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleProfilePhotoUpload}
                disabled={uploadingPhoto}
              />
              <Button type="button" size="sm" variant="outline" isLoading={uploadingPhoto} onClick={() => fileInputRef.current?.click()}>
                {uploadingPhoto ? 'アップロード中...' : '写真を選ぶ'}
              </Button>
              {uploadMessage ? (
                <p className={`text-xs ${uploadMessage.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>{uploadMessage.text}</p>
              ) : null}
            </div>
          </div>
        </FormSection>
      </div>

      {saveError && <p role="alert" className="mt-6 text-sm text-red-600">{saveError}</p>}

      <StepActionBar
        onBack={() => router.push('/cv/2')}
        primary={{ label: saveError ? 'もう一度保存する' : 'PDFを保存', onClick: onSaveAndOutput, loading: saving, disabled: !fullData || busy }}
      />
    </div>
  );
}
