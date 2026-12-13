'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useStepRouter } from '@/lib/navigation/use-step-router';
import { useForm } from 'react-hook-form';
import { Input } from '@/components/form/Input';
import { YearMonthFields } from '@/components/form/YearMonthFields';
import { Button } from '@/components/ui/Button';
import { PageIntro } from '@/components/layout/PageIntro';
import { FormSection } from '@/components/layout/FormSection';
import { ChoiceGroup } from '@/components/wizard/ChoiceGroup';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { BRAND_STORAGE_KEYS, getStorageItemWithLegacyFallback } from '@/lib/storage/branding';
import type { ResumeEducationRow } from '@/lib/db/resume';
import { loadResumeResource, mutateResumeResource } from '@/lib/storage/resume-resource';
import { ensureResumeId, retryPendingResumeSave } from '@/lib/storage/resume-save';
import {
  EDUCATION_END_LABEL,
  SCHOOL_TYPES,
  degreeForStatus,
  educationStatusOf,
  suggestEducation,
  type Dob,
  type EducationStatus,
  type SchoolType,
} from '@/lib/resume/education-suggest';

type Education = {
  id?: string;
  school_name: string;
  department?: string;
  degree?: string;
  start_year: number;
  start_month: number;
  end_year?: number;
  end_month?: number;
};

type EducationRow = Education | ResumeEducationRow;

const statusOptions: { value: EducationStatus; label: string }[] = [
  { value: 'graduated', label: '卒業' },
  { value: 'enrolled', label: '在学中' },
  { value: 'withdrawn', label: '中退' },
];

const endLegend: Record<EducationStatus, string> = {
  graduated: '卒業年月',
  enrolled: '卒業予定年月',
  withdrawn: '退学年月',
};

const thisYear = new Date().getFullYear();
const isYear = (value: unknown) => Number.isInteger(value) && (value as number) >= 1900 && (value as number) <= thisYear + 10;
const isMonth = (value: unknown) => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 12;

export default function ResumeStep3() {
  const router = useStepRouter();
  const [educations, setEducations] = useState<EducationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dob, setDob] = useState<Dob>({});
  const [schoolType, setSchoolType] = useState<SchoolType | null>(null);
  const [status, setStatus] = useState<EducationStatus>('graduated');
  // 本人が年月を書き換えたら「候補」ではなくなる
  const [isSuggested, setIsSuggested] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const {
    register, handleSubmit, reset, setValue, getValues, watch, setError, clearErrors,
    formState: { errors },
  } = useForm<Education>({ defaultValues: { school_name: '', department: '' } });

  const [startYear, startMonth, endYear, endMonth] = watch(['start_year', 'start_month', 'end_year', 'end_month']);

  const loadEducations = (resumeId: string, isActive: () => boolean = () => true) => {
    setLoading(true);
    setLoadError(false);
    loadResumeResource(resumeId, 'education')
      .then((data) => { if (isActive() && data.educations) setEducations(data.educations); })
      .catch(() => { if (isActive()) setLoadError(true); })
      .finally(() => { if (isActive()) setLoading(false); });
  };

  const retryLoad = async () => {
    const resumeId = ensureResumeId();
    // 未送信の保存が残っていると読み込めないため、先に再送する
    await retryPendingResumeSave(resumeId).catch(() => false);
    loadEducations(resumeId);
  };

  useEffect(() => {
    const resumeId = getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.resumeId.current, BRAND_STORAGE_KEYS.resumeId.legacy);
    if (!resumeId) {
      router.push('/resume/1');
      return;
    }

    let active = true;
    loadEducations(resumeId, () => active);
    // 候補の計算に生年月日を使う（読めなければ候補なしで手入力）
    loadResumeResource(resumeId, 'profile')
      .then((data) => {
        if (active && data.resume) setDob({ year: data.resume.dob_year, month: data.resume.dob_month, day: data.resume.dob_day });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [router]);

  // 直前の学校の卒業年月（いちばん遅いもの）
  const previousEnd = useMemo(() => {
    const ended = educations.filter((edu) => edu.end_year);
    if (!ended.length) return null;
    return ended.reduce((latest, edu) =>
      ((edu.end_year ?? 0) * 100 + (edu.end_month ?? 0)) > ((latest.end_year ?? 0) * 100 + (latest.end_month ?? 0)) ? edu : latest);
  }, [educations]);

  const applySuggestion = (type: SchoolType) => {
    const suggestion = suggestEducation(type, dob, previousEnd);
    if (!suggestion) {
      setIsSuggested(false);
      return;
    }
    setValue('start_year', suggestion.start_year);
    setValue('start_month', suggestion.start_month);
    setValue('end_year', suggestion.end_year);
    setValue('end_month', suggestion.end_month);
    clearErrors(['start_year', 'end_year']);
    setIsSuggested(true);
  };

  const onSelectType = (value: string) => {
    const type = value as SchoolType;
    setSchoolType(type);
    applySuggestion(type);
  };

  // 浪人・留年・留学などで1年ずらす
  const shiftYears = (delta: number) => {
    const start = Number(getValues('start_year'));
    const end = Number(getValues('end_year'));
    if (Number.isFinite(start)) setValue('start_year', start + delta);
    if (Number.isFinite(end)) setValue('end_year', end + delta);
  };

  const markEdited = { onChange: () => setIsSuggested(false) };

  const onAdd = async (data: Education) => {
    const resumeId = getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.resumeId.current, BRAND_STORAGE_KEYS.resumeId.legacy);
    if (!resumeId) return;

    if (!isYear(data.start_year) || !isMonth(data.start_month)) {
      setError('start_year', { message: '入学年月を確認してください（年は西暦4桁、月は1〜12）' });
      return;
    }
    const hasEnd = isYear(data.end_year) && isMonth(data.end_month);
    if (status !== 'enrolled' && !hasEnd) {
      setError('end_year', { message: `${endLegend[status]}を入力してください` });
      return;
    }
    if (hasEnd && (data.end_year as number) * 100 + (data.end_month as number) < data.start_year * 100 + data.start_month) {
      setError('end_year', { message: `${endLegend[status]}が入学年月より前になっています` });
      return;
    }

    const payload = {
      resume_id: resumeId,
      school_name: data.school_name.trim(),
      department: data.department?.trim() || undefined,
      degree: degreeForStatus(status),
      start_year: data.start_year,
      start_month: data.start_month,
      end_year: hasEnd ? data.end_year : undefined,
      end_month: hasEnd ? data.end_month : undefined,
    };

    setAdding(true);
    setAddError(null);
    try {
      const res = await mutateResumeResource(resumeId, '/api/data/education', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const saved = await res.json();
      setEducations((previous) => [...previous, { ...payload, id: saved.id }]);
      reset({ school_name: '', department: '' });
      setSchoolType(null);
      setStatus('graduated');
      setIsSuggested(false);
    } catch {
      setAddError('学歴を追加できませんでした。入力内容はそのままです。接続を確認してもう一度「確認して追加」を押してください。');
    } finally {
      setAdding(false);
    }
  };

  const onDelete = async (edu: EducationRow) => {
    if (!edu.id) return;
    if (!confirm(`「${edu.school_name}」の学歴を削除しますか？`)) return;
    try {
      const resumeId = ensureResumeId();
      await mutateResumeResource(resumeId, '/api/data/education?id=' + encodeURIComponent(edu.id), { method: 'DELETE' });
      setEducations((previous) => previous.filter((e) => e.id !== edu.id));
    } catch {
      setAddError('学歴を削除できませんでした。接続を確認してもう一度お試しください。');
    }
  };

  const candidateNote = isSuggested ? '（候補）' : '';
  const canSummarize = isYear(Number(startYear)) && isMonth(Number(startMonth));
  const summaryEnd = isYear(Number(endYear)) && isMonth(Number(endMonth))
    ? `${endYear}年${endMonth}月 ${EDUCATION_END_LABEL[status]}`
    : status === 'enrolled' ? '在学中' : '';

  return (
    <div className="lx">
      <PageIntro
        eyebrow="Step 03 — Education"
        title="学校と在籍期間"
        description="学校の区分を選ぶと、生年月日から入学・卒業年月の候補を表示します。候補は確認して必要に応じて直してから追加してください。"
      />
      <div className="@container space-y-12">
        <FormSection index={0} title="登録済みの学歴">
          <div className="space-y-3">
            {loading && <p className="text-sm text-gray-400">学歴を読み込み中...</p>}
            {loadError && (
              <div role="alert" className="space-y-2">
                <p className="text-sm text-red-600">学歴を読み込めませんでした。接続を確認して、もう一度読み込んでください。</p>
                <Button variant="outline" onClick={retryLoad} className="w-auto px-4 text-sm">もう一度読み込む</Button>
              </div>
            )}
            {!loading && !loadError && educations.length === 0 && <p className="text-sm text-gray-500">学歴はまだ登録されていません。</p>}

            {educations.map((edu) => {
              const eduStatus = educationStatusOf(edu);
              return (
                <div key={edu.id} className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-4">
                  <div className="min-w-0 space-y-1">
                    <div className="break-words font-semibold text-gray-900">{edu.school_name}</div>
                    {edu.department ? <div className="break-words text-sm text-gray-600">{edu.department}</div> : null}
                    <div className="text-xs tabular-nums text-gray-500">
                      {edu.start_year}年{edu.start_month}月 入学 〜{' '}
                      {edu.end_year ? `${edu.end_year}年${edu.end_month}月 ${EDUCATION_END_LABEL[eduStatus]}` : '在学中'}
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <div className="w-24">
                      <Button variant="outline" onClick={() => onDelete(edu)} className="text-sm text-red-600 border-red-200">
                        削除
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </FormSection>

        <FormSection index={1} title="学歴を追加">
          <p className="-mt-2 text-xs leading-relaxed text-gray-500">
            最終学歴が高卒までの方は中学校から、専門卒以上の方は高校から入力します。中途退学の場合は退学した学校まで入力してください。
          </p>
          <form id="education-form" onSubmit={handleSubmit(onAdd)} className="space-y-6" noValidate>
            <ChoiceGroup
              legend="学校の区分"
              note="候補の計算に使います"
              options={SCHOOL_TYPES.map((type) => ({ value: type.value, label: type.label }))}
              value={schoolType}
              onChange={onSelectType}
            />

            <div className="grid grid-cols-1 gap-x-4 @md:grid-cols-2">
              <Input
                label="学校名"
                {...register('school_name', { validate: (value) => value.trim() ? true : '学校名を入力してください' })}
                error={errors.school_name?.message}
                placeholder={schoolType ? `サンプル${SCHOOL_TYPES.find((t) => t.value === schoolType)?.label}` : '〇〇高等学校'}
              />
              <Input label="学部・学科（任意）" {...register('department')} placeholder="経済学部" />
            </div>

            <ChoiceGroup
              legend="卒業区分"
              options={statusOptions}
              value={status}
              onChange={(value) => { setStatus(value as EducationStatus); clearErrors('end_year'); }}
            />

            <div className="space-y-4">
              <div>
                <YearMonthFields
                  label={`入学年月${candidateNote}`}
                  year={register('start_year', { valueAsNumber: true, ...markEdited })}
                  month={register('start_month', { valueAsNumber: true, ...markEdited })}
                />
                {errors.start_year?.message && <p className="mt-1 text-sm text-red-600">{errors.start_year.message}</p>}
              </div>
              <div>
                <YearMonthFields
                  label={`${endLegend[status]}${candidateNote}${status === 'enrolled' ? '（分かれば）' : ''}`}
                  year={register('end_year', { valueAsNumber: true, ...markEdited })}
                  month={register('end_month', { valueAsNumber: true, ...markEdited })}
                />
                {errors.end_year?.message && <p className="mt-1 text-sm text-red-600">{errors.end_year.message}</p>}
              </div>
              {schoolType && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <span>浪人・留年・留学などで年がずれる場合</span>
                  <button type="button" onClick={() => { shiftYears(-1); setIsSuggested(false); }} className="min-h-[44px] rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-700 hover:bg-gray-50">
                    1年前にする
                  </button>
                  <button type="button" onClick={() => { shiftYears(1); setIsSuggested(false); }} className="min-h-[44px] rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-700 hover:bg-gray-50">
                    1年後にする
                  </button>
                </div>
              )}
            </div>

            {canSummarize && (
              <p className="rounded-lg bg-gray-100/70 px-4 py-3 text-sm text-gray-700">
                {startYear}年{startMonth}月 入学{summaryEnd ? ` 〜 ${summaryEnd}` : ''} として追加します。
              </p>
            )}
            {addError && <p role="alert" className="text-sm text-red-600">{addError}</p>}
            <Button type="submit" variant="outline" isLoading={adding} className="font-semibold">
              確認して追加
            </Button>
          </form>
        </FormSection>
      </div>

      <StepActionBar
        onBack={() => router.push('/resume/2')}
        primary={{ label: '職歴へ', onClick: () => router.push('/resume/4'), disabled: educations.length === 0 }}
      >
        {educations.length === 0 && !loading ? (
          <p className="text-center text-xs text-gray-500">学歴を1件以上追加すると次へ進めます</p>
        ) : null}
      </StepActionBar>
    </div>
  );
}
