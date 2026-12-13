'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useStepRouter } from '@/lib/navigation/use-step-router';
import { useForm } from 'react-hook-form';
import { Input } from '@/components/form/Input';
import { Textarea } from '@/components/form/Textarea';
import { YearMonthFields } from '@/components/form/YearMonthFields';
import { Button } from '@/components/ui/Button';
import { PageIntro } from '@/components/layout/PageIntro';
import { FormSection } from '@/components/layout/FormSection';
import { ChoiceGroup } from '@/components/wizard/ChoiceGroup';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { BRAND_STORAGE_KEYS, getStorageItemWithLegacyFallback } from '@/lib/storage/branding';
import type { ResumeWorkRow } from '@/lib/db/resume';
import { loadResumeResource, mutateResumeResource } from '@/lib/storage/resume-resource';
import { ensureResumeId, retryPendingResumeSave } from '@/lib/storage/resume-save';
import { JOB_CATEGORIES, composeDescription, guessCategory, parseDescription } from '@/lib/resume/work-tasks';

type Work = {
  id?: string;
  company_name: string;
  department?: string | null;
  position?: string | null;
  start_year: number;
  start_month: number;
  end_year?: number | null;
  end_month?: number | null;
  is_current?: boolean | null;
  description?: string | null;
};

type WorkForm = {
  company_name: string;
  department: string;
  position: string;
  start_year: number;
  start_month: number;
  end_year?: number;
  end_month?: number;
  is_current: boolean;
};

type WorkRow = Work | ResumeWorkRow;

const emptyForm: WorkForm = {
  company_name: '', department: '', position: '',
  start_year: NaN, start_month: NaN, end_year: undefined, end_month: undefined, is_current: false,
};

const thisYear = new Date().getFullYear();
const isYear = (value: unknown) => Number.isInteger(value) && (value as number) >= 1900 && (value as number) <= thisYear + 1;
const isMonth = (value: unknown) => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 12;

const periodText = (work: WorkRow) => {
  const end = work.is_current
    ? '在職中'
    : work.end_year && work.end_month ? `${work.end_year}年${work.end_month}月` : '退職年月未入力';
  return `${work.start_year}年${work.start_month}月 〜 ${end}`;
};

export default function ResumeStep4() {
  const router = useStepRouter();
  const [works, setWorks] = useState<WorkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  // null: 一覧 / 'new': 勤務先の追加 / それ以外: その勤務先の編集
  const [editing, setEditing] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [tasks, setTasks] = useState<string[]>([]);
  const [freeText, setFreeText] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const {
    register, handleSubmit, reset, watch, setError, setValue,
    formState: { errors },
  } = useForm<WorkForm>({ defaultValues: emptyForm });
  const isCurrent = watch('is_current');

  useEffect(() => {
    if (isCurrent) {
      setValue('end_year', undefined);
      setValue('end_month', undefined);
    }
  }, [isCurrent, setValue]);

  const loadWorks = (resumeId: string, isActive: () => boolean = () => true) => {
    setLoading(true);
    setLoadError(false);
    loadResumeResource(resumeId, 'work')
      .then((data) => { if (isActive() && data.works) setWorks(data.works); })
      .catch(() => { if (isActive()) setLoadError(true); })
      .finally(() => { if (isActive()) setLoading(false); });
  };

  useEffect(() => {
    const resumeId = getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.resumeId.current, BRAND_STORAGE_KEYS.resumeId.legacy);
    if (!resumeId) {
      router.push('/resume/1');
      return;
    }
    let active = true;
    loadWorks(resumeId, () => active);
    return () => { active = false; };
  }, [router]);

  const retryLoad = async () => {
    const resumeId = ensureResumeId();
    // 未送信の保存が残っていると読み込めないため、先に再送する
    await retryPendingResumeSave(resumeId).catch(() => false);
    loadWorks(resumeId);
  };

  const editingWork = useMemo(() => works.find((work) => work.id === editing) ?? null, [works, editing]);
  const categoryTasks = JOB_CATEGORIES.find((item) => item.value === category)?.tasks ?? [];
  // 職種を切り替えても、選んだ業務は残す（他の職種の業務も表示する）
  const visibleTasks = [...categoryTasks, ...tasks.filter((task) => !categoryTasks.includes(task))];

  const openEditor = (target: WorkRow | null) => {
    setSaveError(null);
    if (target) {
      const parsed = parseDescription(target.description);
      reset({
        company_name: target.company_name ?? '',
        department: target.department ?? '',
        position: target.position ?? '',
        start_year: target.start_year ?? NaN,
        start_month: target.start_month ?? NaN,
        end_year: target.end_year ?? undefined,
        end_month: target.end_month ?? undefined,
        is_current: !!target.is_current,
      });
      setTasks(parsed.tasks);
      setFreeText(parsed.freeText);
      setCategory(guessCategory(parsed.tasks));
      setEditing(target.id ?? null);
    } else {
      reset(emptyForm);
      setTasks([]);
      setFreeText('');
      setCategory(null);
      setEditing('new');
    }
    window.scrollTo({ top: 0 });
  };

  const closeEditor = () => {
    setEditing(null);
    setSaveError(null);
    window.scrollTo({ top: 0 });
  };

  const onSave = async (data: WorkForm) => {
    const resumeId = getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.resumeId.current, BRAND_STORAGE_KEYS.resumeId.legacy);
    if (!resumeId) return;

    if (!isYear(data.start_year) || !isMonth(data.start_month)) {
      setError('start_year', { message: '入社年月を確認してください（年は西暦4桁、月は1〜12）' });
      return;
    }
    const hasEnd = !data.is_current && isYear(data.end_year) && isMonth(data.end_month);
    if (hasEnd && (data.end_year as number) * 100 + (data.end_month as number) < data.start_year * 100 + data.start_month) {
      setError('end_year', { message: '退社年月が入社年月より前になっています' });
      return;
    }

    const payload = {
      resume_id: resumeId,
      company_name: data.company_name.trim(),
      department: data.department.trim() || undefined,
      position: data.position.trim() || undefined,
      start_year: data.start_year,
      start_month: data.start_month,
      end_year: hasEnd ? data.end_year : undefined,
      end_month: hasEnd ? data.end_month : undefined,
      is_current: data.is_current,
      // 選んだ業務と自由記述だけを保存する
      description: composeDescription(tasks, freeText) || undefined,
    };

    setSaving(true);
    setSaveError(null);
    try {
      if (editing && editing !== 'new') {
        await mutateResumeResource(resumeId, '/api/data/work', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, id: editing }),
        });
        // 編集した勤務先だけを置き換える
        setWorks((previous) => previous.map((work) => (work.id === editing ? { ...work, ...payload, id: editing } : work)));
      } else {
        const res = await mutateResumeResource(resumeId, '/api/data/work', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const saved = await res.json();
        setWorks((previous) => [...previous, { ...payload, id: saved.id }]);
      }
      closeEditor();
    } catch {
      setSaveError('職歴を保存できませんでした。入力内容はそのままです。接続を確認してもう一度「職歴に反映」を押してください。');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!editingWork?.id) return;
    if (!confirm(`「${editingWork.company_name}」の職歴を削除しますか？この操作は取り消せません。`)) return;
    try {
      const resumeId = ensureResumeId();
      await mutateResumeResource(resumeId, '/api/data/work?id=' + encodeURIComponent(editingWork.id), { method: 'DELETE' });
      setWorks((previous) => previous.filter((work) => work.id !== editingWork.id));
      closeEditor();
    } catch {
      setSaveError('職歴を削除できませんでした。接続を確認してもう一度お試しください。');
    }
  };

  if (editing) {
    const isNew = editing === 'new';
    return (
      <div className="lx">
        <PageIntro
          eyebrow="Step 04 — Career"
          title={isNew ? '勤務先を追加' : 'この職歴を編集'}
          description={isNew ? '勤務先と在籍期間、担当した仕事を入力します。' : `「${editingWork?.company_name ?? ''}」の情報だけを変更します。ほかの勤務先は変わりません。`}
        />
        <form id="work-form" onSubmit={handleSubmit(onSave)} className="@container space-y-12" noValidate>
          <FormSection index={0} title="勤務先">
            <Input
              label="会社名・店舗名"
              {...register('company_name', { validate: (value) => value.trim() ? true : '会社名・店舗名を入力してください' })}
              error={errors.company_name?.message}
              placeholder="株式会社〇〇"
            />
            <div className="grid grid-cols-1 gap-x-4 @md:grid-cols-2">
              <Input label="部署・店舗（任意）" {...register('department')} placeholder="販売部" />
              <Input label="役職・雇用形態（任意）" {...register('position')} placeholder="販売スタッフ" />
            </div>
          </FormSection>

          <FormSection index={1} title="在籍期間">
            <div className="space-y-4">
              <div>
                <YearMonthFields label="入社年月" year={register('start_year', { valueAsNumber: true })} month={register('start_month', { valueAsNumber: true })} />
                {errors.start_year?.message && <p className="mt-1 text-sm text-red-600">{errors.start_year.message}</p>}
              </div>
              <label className="flex min-h-[44px] items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" {...register('is_current')} />
                現在もこの勤務先で働いている
              </label>
              {!isCurrent && (
                <div>
                  <YearMonthFields label="退社年月" year={register('end_year', { valueAsNumber: true })} month={register('end_month', { valueAsNumber: true })} />
                  {errors.end_year?.message && <p className="mt-1 text-sm text-red-600">{errors.end_year.message}</p>}
                </div>
              )}
            </div>
          </FormSection>

          <FormSection index={2} title="どんな仕事をしましたか？">
            <ChoiceGroup
              legend="職種"
              note="業務の例を表示します"
              options={JOB_CATEGORIES.map((item) => ({ value: item.value, label: item.label }))}
              value={category}
              onChange={setCategory}
            />
            {visibleTasks.length > 0 ? (
              <ChoiceGroup
                legend="担当業務"
                note={tasks.length ? `${tasks.length}件選択中・複数選べます` : '複数選べます'}
                multiple
                options={visibleTasks.map((task) => ({ value: task, label: task }))}
                value={tasks}
                onChange={setTasks}
              />
            ) : (
              <p className="text-xs text-gray-500">職種を選ぶと、担当業務の例が表示されます。</p>
            )}
            <Textarea
              label="ほかの業務や補足（任意）"
              rows={4}
              value={freeText}
              onChange={(event) => setFreeText(event.target.value)}
              placeholder="例：返品の手順を新人に説明しました。"
              containerClassName="mb-0"
            />
            <p className="rounded-lg bg-gray-100/70 px-4 py-3 text-xs leading-relaxed text-gray-600">
              選んだ業務と補足は、職務経歴書と職務要約の下書きに使います。選ばなかった業務は使いません。
            </p>
          </FormSection>

          {saveError && <p role="alert" className="text-sm text-red-600">{saveError}</p>}

          {!isNew && (
            <div className="border-t border-gray-100 pt-6">
              <p className="mb-2 text-xs text-gray-500">この勤務先を職歴から外す場合</p>
              <div className="w-40">
                <Button type="button" variant="outline" onClick={onDelete} className="text-sm text-red-600 border-red-200">
                  この職歴を削除
                </Button>
              </div>
            </div>
          )}
        </form>

        <StepActionBar
          onBack={closeEditor}
          backLabel="一覧へ"
          primary={{ label: '職歴に反映', type: 'submit', form: 'work-form', loading: saving }}
        />
      </div>
    );
  }

  return (
    <div className="lx">
      <PageIntro
        eyebrow="Step 04 — Career"
        title="勤務先を確認"
        description="勤務先ごとに在籍期間と担当業務を確認できます。変更は勤務先ごとに行います。"
      />
      <div className="space-y-4">
        {loading && <p className="text-sm text-gray-400">職歴を読み込み中...</p>}
        {loadError && (
          <div role="alert" className="space-y-2">
            <p className="text-sm text-red-600">職歴を読み込めませんでした。接続を確認して、もう一度読み込んでください。</p>
            <Button variant="outline" onClick={retryLoad} className="w-auto px-4 text-sm">もう一度読み込む</Button>
          </div>
        )}
        {!loading && !loadError && works.length === 0 && (
          <p className="text-sm text-gray-500">職歴はまだ登録されていません。アルバイト・パートの経験も登録できます。</p>
        )}

        {works.map((work) => {
          const { tasks: workTasks, freeText: workFree } = parseDescription(work.description);
          return (
            <article key={work.id} className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
              <div className="min-w-0 space-y-1">
                <h3 className="break-words font-semibold text-gray-900">{work.company_name}</h3>
                <p className="text-sm tabular-nums text-gray-600">{periodText(work)}</p>
                {(work.department || work.position) && (
                  <p className="break-words text-sm text-gray-600">{[work.department, work.position].filter(Boolean).join('　')}</p>
                )}
              </div>
              {workTasks.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="担当業務">
                  {workTasks.map((task) => (
                    <li key={task} className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1 text-xs text-gray-700">{task}</li>
                  ))}
                </ul>
              )}
              {workFree && <p className="line-clamp-3 whitespace-pre-wrap text-sm text-gray-600">{workFree}</p>}
              <Button variant="outline" onClick={() => openEditor(work)} className="justify-between font-semibold">
                この職歴を編集する
                <span aria-hidden="true" className="text-gray-400">›</span>
              </Button>
            </article>
          );
        })}

        {!loading && !loadError && (
          <Button variant="outline" onClick={() => openEditor(null)} className="justify-start gap-2 font-semibold">
            <span aria-hidden="true">＋</span>
            勤務先を追加する
          </Button>
        )}
      </div>

      <StepActionBar
        onBack={() => router.push('/resume/3')}
        primary={{ label: '希望条件へ', onClick: () => router.push('/resume/5'), disabled: works.length === 0 }}
      >
        {works.length === 0 && !loading ? (
          <p className="text-center text-xs text-gray-500">勤務先を1件以上追加すると次へ進めます</p>
        ) : null}
      </StepActionBar>
    </div>
  );
}
