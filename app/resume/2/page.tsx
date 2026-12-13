'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useStepRouter } from '@/lib/navigation/use-step-router';
import { Input } from '@/components/form/Input';
import { PageIntro } from '@/components/layout/PageIntro';
import { FormSection } from '@/components/layout/FormSection';
import { ChoiceGroup, type ChoiceOption } from '@/components/wizard/ChoiceGroup';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { loadResumeResource } from '@/lib/storage/resume-resource';
import { ensureResumeId, hasPendingResumeSave, retryPendingResumeSave, saveResumePatchInBackground } from '@/lib/storage/resume-save';

// 保存する値は従来と同じ文字列（CRM・PDFの表示を変えないため）
const statusOptions: ChoiceOption[] = [
  { value: '在職中', label: '在職中', description: '現在の職場で働いている' },
  { value: '離職中', label: '離職中', description: '今は仕事をしていない' },
  { value: '学生', label: '学生' },
];

const joiningOptions: ChoiceOption[] = [
  { value: 'すぐにでも', label: 'すぐにでも' },
  { value: '3ヶ月以内', label: '3か月以内' },
  { value: '半年以内', label: '半年以内' },
  { value: '未定', label: '未定' },
];

const changeOptions: ChoiceOption[] = [
  { value: '0', label: '0回' },
  { value: '1', label: '1回' },
  { value: '2', label: '2回' },
  { value: '3+', label: '3回以上' },
];

type ChangeChoice = '0' | '1' | '2' | '3+';

const toChangeChoice = (count: number | null | undefined): ChangeChoice | null => {
  if (count == null || !Number.isFinite(count)) return null;
  if (count >= 3) return '3+';
  return String(Math.max(0, Math.trunc(count))) as ChangeChoice;
};

export default function ResumeStep2() {
  const router = useStepRouter();
  // null は「未回答」。「未定」は選択肢として区別して保存する
  const [currentStatus, setCurrentStatus] = useState<string | null>(null);
  const [joiningDate, setJoiningDate] = useState<string | null>(null);
  const [changeChoice, setChangeChoice] = useState<ChangeChoice | null>(null);
  const [exactCount, setExactCount] = useState('');
  const [exactError, setExactError] = useState<string | undefined>();
  const touched = useRef(false);

  useEffect(() => {
    const resumeId = ensureResumeId();
    if (!resumeId) return;
    if (hasPendingResumeSave(resumeId)) void retryPendingResumeSave(resumeId);

    let active = true;
    // 戻ってきたときも、保存済みの選択を表示する
    loadResumeResource(resumeId, 'bundle')
      .then((data) => {
        const resume = data?.resume;
        if (!active || !resume || touched.current) return;
        setCurrentStatus(resume.current_status ?? null);
        setJoiningDate(resume.desired_joining_date ?? null);
        const count = resume.job_change_count ?? null;
        setChangeChoice(toChangeChoice(count));
        if (count != null && count >= 3) setExactCount(String(count));
      })
      .catch(() => {
        // 読み込めなくても未回答のまま入力を続けられる
      });
    return () => { active = false; };
  }, []);

  const markTouched = () => { touched.current = true; };

  const onNext = () => {
    const resumeId = ensureResumeId();
    if (!resumeId) {
      router.push('/resume/1');
      return;
    }

    let jobChangeCount: number | undefined;
    if (changeChoice === '3+') {
      const parsed = Number(exactCount);
      if (!exactCount.trim() || !Number.isInteger(parsed) || parsed < 3 || parsed > 99) {
        setExactError('3以上の回数を数字で入力してください');
        document.getElementById('job-change-exact')?.focus();
        return;
      }
      jobChangeCount = parsed;
    } else if (changeChoice !== null) {
      jobChangeCount = Number(changeChoice);
    }

    // 未回答の項目は送らず、保存済みの値を消さない
    const payload: Record<string, unknown> = { resume_id: resumeId };
    if (currentStatus) payload.current_status = currentStatus;
    if (joiningDate) payload.desired_joining_date = joiningDate;
    if (jobChangeCount !== undefined) payload.job_change_count = jobChangeCount;

    if (Object.keys(payload).length > 1) saveResumePatchInBackground(payload);
    router.push('/resume/3');
  };

  return (
    <div className="lx">
      <PageIntro
        eyebrow="Step 02 — Status"
        title="現在の状況を教えてください"
        description="当てはまるものをひとつずつ選んでください。分からない項目は飛ばして進めます。"
      />
      <div className="@container space-y-12">
        <FormSection index={0} title="就業状況">
          <ChoiceGroup
            legend="現在の就業状況"
            hideLegend
            layout="list"
            options={statusOptions}
            value={currentStatus}
            onChange={(value) => { markTouched(); setCurrentStatus(value); }}
          />
        </FormSection>

        <FormSection index={1} title="入社を希望する時期">
          <ChoiceGroup
            legend="入社を希望する時期"
            hideLegend
            options={joiningOptions}
            value={joiningDate}
            onChange={(value) => { markTouched(); setJoiningDate(value); }}
          />
        </FormSection>

        <FormSection index={2} title="これまでの転職回数">
          <ChoiceGroup
            legend="これまでの転職回数"
            hideLegend
            options={changeOptions}
            value={changeChoice}
            onChange={(value) => {
              markTouched();
              setChangeChoice(value as ChangeChoice);
              setExactError(undefined);
            }}
          />
          {changeChoice === '3+' && (
            <div className="lx-expand">
              <Input
                id="job-change-exact"
                label="正確な転職回数"
                type="number"
                inputMode="numeric"
                min={3}
                max={99}
                suffix="回"
                containerClassName="max-w-[12rem]"
                value={exactCount}
                error={exactError}
                onChange={(event) => {
                  markTouched();
                  setExactCount(event.target.value);
                  setExactError(undefined);
                }}
              />
            </div>
          )}
        </FormSection>
      </div>

      <StepActionBar onBack={() => router.push('/resume/1')} primary={{ label: '学歴へ', onClick: onNext }} />
    </div>
  );
}
