'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useStepRouter } from '@/lib/navigation/use-step-router';
import { PageIntro } from '@/components/layout/PageIntro';
import { FormSection } from '@/components/layout/FormSection';
import { TagSelector } from '@/components/ui/TagSelector';
import { Disclosure } from '@/components/wizard/Disclosure';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { loadResumeResource } from '@/lib/storage/resume-resource';
import { ensureResumeId, saveResumePatchInBackground } from '@/lib/storage/resume-save';

type Field = 'desired_occupations' | 'desired_industries' | 'desired_locations' | 'licenses_qualifications';
type Values = Record<Field, string[]>;

const empty: Values = {
  desired_occupations: [],
  desired_industries: [],
  desired_locations: [],
  licenses_qualifications: [],
};

const LICENSE_MAX = 10;

const summaryOf = (values: string[], none = '未選択') => (values.length ? values.join('、') : none);

export default function ResumeStep5() {
  const router = useStepRouter();
  const [values, setValues] = useState<Values>(empty);
  const [loaded, setLoaded] = useState(false);
  // 読み込みに失敗した場合、本人が触れていない項目は送らない（保存済みの希望や資格を消さないため）
  const touched = useRef<Set<Field>>(new Set());
  const [licenseOptions, setLicenseOptions] = useState<string[]>([]);
  const [customLicense, setCustomLicense] = useState('');

  useEffect(() => {
    const resumeId = ensureResumeId();
    if (!resumeId) return;
    let active = true;
    loadResumeResource(resumeId, 'bundle')
      .then((data) => {
        const resume = data?.resume;
        if (!active || !resume) return;
        setValues((current) => {
          const next = { ...current };
          for (const field of Object.keys(empty) as Field[]) {
            if (!touched.current.has(field)) next[field] = resume[field] ?? [];
          }
          return next;
        });
        setLoaded(true);
      })
      .catch(() => {});
    // 候補にない資格を見分けるため、資格の候補名を読む
    fetch('/api/data/lookups')
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: Array<{ category: string; name: string }>) => {
        if (active) setLicenseOptions(rows.filter((row) => row.category === 'license').map((row) => row.name));
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const update = (field: Field) => (next: string[]) => {
    touched.current.add(field);
    setValues((current) => ({ ...current, [field]: next }));
  };

  const licenses = values.licenses_qualifications;
  const customLicenses = licenses.filter((name) => !licenseOptions.includes(name));

  const addCustomLicense = () => {
    const name = customLicense.trim();
    if (!name || licenses.includes(name) || licenses.length >= LICENSE_MAX) return;
    update('licenses_qualifications')([...licenses, name]);
    setCustomLicense('');
  };

  const payloadFields = () => {
    const payload: Partial<Values> = {};
    for (const field of Object.keys(empty) as Field[]) {
      if (loaded || touched.current.has(field)) payload[field] = values[field];
    }
    return payload;
  };

  const goNext = (includeValues: boolean) => {
    const resumeId = ensureResumeId();
    if (!resumeId) return;
    saveResumePatchInBackground({
      resume_id: resumeId,
      // 後で入力する場合も、入力済みの希望条件や資格は送らずに残す
      ...(includeValues ? payloadFields() : {}),
      step5_complete: true,
    });
    router.push('/cv/1');
  };

  return (
    <div className="lx">
      <PageIntro
        eyebrow="Step 05 — Preferences"
        title="希望は決まっていますか？"
        description="未定の項目は飛ばして、後から入力できます。"
      />

      <div className="space-y-12">
        <FormSection index={0} title="希望職種">
          <p className="-mt-2 text-xs text-gray-500">最大3つまで選べます</p>
          <TagSelector category="occupation" selected={values.desired_occupations} onChange={update('desired_occupations')} />
        </FormSection>

        <FormSection index={1} title="そのほかの希望と資格">
          <div className="space-y-3">
            <Disclosure title="希望業界" summary={summaryOf(values.desired_industries)}>
              <p className="mb-3 text-xs text-gray-500">最大3つまで選べます</p>
              <TagSelector category="industry" selected={values.desired_industries} onChange={update('desired_industries')} />
            </Disclosure>
            <Disclosure title="希望勤務地" summary={summaryOf(values.desired_locations)}>
              <p className="mb-3 text-xs text-gray-500">最大3つまで選べます</p>
              <TagSelector category="location" selected={values.desired_locations} onChange={update('desired_locations')} />
            </Disclosure>
            <Disclosure title="資格・免許" summary={summaryOf(licenses, '未入力')}>
              <div className="space-y-4">
                <TagSelector
                  category="license"
                  selected={licenses}
                  onChange={update('licenses_qualifications')}
                  maxSelect={LICENSE_MAX}
                />
                {customLicenses.length > 0 && (
                  <ul className="flex flex-wrap gap-2" aria-label="追加した資格">
                    {customLicenses.map((name) => (
                      <li key={name}>
                        <button
                          type="button"
                          onClick={() => update('licenses_qualifications')(licenses.filter((item) => item !== name))}
                          aria-label={`${name}を外す`}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-blue-600 bg-blue-600 px-4 py-2 text-sm text-white"
                        >
                          {name}
                          <span aria-hidden="true">×</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div>
                  <label htmlFor="custom-license" className="mb-1 block text-sm font-medium text-gray-700">
                    候補にない資格を追加
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="custom-license"
                      value={customLicense}
                      onChange={(event) => setCustomLicense(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                          event.preventDefault();
                          addCustomLicense();
                        }
                      }}
                      placeholder="例：販売士3級"
                      maxLength={100}
                      className="block min-h-[44px] w-full min-w-0 rounded-md border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 shadow-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={addCustomLicense}
                      disabled={!customLicense.trim() || licenses.length >= LICENSE_MAX}
                      className="min-h-[44px] shrink-0 rounded-md border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      追加
                    </button>
                  </div>
                  {licenses.length >= LICENSE_MAX && (
                    <p className="mt-1 text-xs text-gray-500">資格・免許は{LICENSE_MAX}件まで登録できます</p>
                  )}
                </div>
              </div>
            </Disclosure>
          </div>
          <p className="text-xs text-gray-500">閉じても選んだ内容は消えません。</p>
        </FormSection>

        <div className="text-center">
          <button
            type="button"
            onClick={() => goNext(false)}
            className="min-h-[44px] rounded-md px-4 text-sm font-semibold text-blue-700 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
          >
            希望条件は後で入力する
          </button>
          <p className="text-xs text-gray-500">入力済みの希望条件や資格は消えません。</p>
        </div>
      </div>

      <StepActionBar onBack={() => router.push('/resume/4')} primary={{ label: '自己PRへ', onClick: () => goNext(true) }} />
    </div>
  );
}
