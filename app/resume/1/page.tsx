'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useStepRouter } from '@/lib/navigation/use-step-router';
import { FieldErrors, SubmitHandler, useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ResumeSchema } from '@/lib/validation/schemas';
import { Input } from '@/components/form/Input';
import { Textarea } from '@/components/form/Textarea';
import { Select } from '@/components/ui/Select';
import { PageIntro } from '@/components/layout/PageIntro';
import { FormSection } from '@/components/layout/FormSection';
import { Disclosure } from '@/components/wizard/Disclosure';
import { StepActionBar } from '@/components/wizard/StepActionBar';
import { BRAND_STORAGE_KEYS, getStorageItemWithLegacyFallback } from '@/lib/storage/branding';
import { isCompletePostalCode, normalizePostalCode } from '@/lib/address/postal-code';
import { ensureResumeId, hasPendingResumeSave, retryPendingResumeSave, saveResumeInBackground } from '@/lib/storage/resume-save';

// 閉じた欄にエラーがあるときに開くため、欄ごとの項目を持つ
const kanaFields = ['last_name_kana', 'first_name_kana', 'gender'] as const;
const addressFields = [
  'postal_code', 'address_prefecture', 'address_city', 'address_line1', 'address_line2',
  'email', 'phone_number', 'contactAddress', 'contactPhone', 'contactEmail',
] as const;
const familyFields = ['dependents_count', 'has_spouse', 'spouse_is_dependent'] as const;
import { loadResumeResource } from '@/lib/storage/resume-resource';

const formSchema = ResumeSchema.omit({ user_id: true });

type FormInput = z.input<typeof formSchema>;

// 生年月日は仮の値を入れず、本人が入力するまで空欄にする（学歴の候補計算にも使うため）
const defaultValues: Partial<FormInput> = {
  gender: '男性',
  last_name_kana: '',
  first_name_kana: '',
  postal_code: '',
  address_prefecture: '',
  address_city: '',
  address_line1: '',
  address_line2: '',
  phone_number: '',
  contactAddress: '',
  contactPhone: '',
  contactEmail: '',
  dependents_count: '',
  has_spouse: false,
  spouse_is_dependent: false,
  email: '',
};

export default function ResumeStep1() {
  const router = useStepRouter();

  const getUserId = () => {
    if (typeof window !== 'undefined') {
      let uid = getStorageItemWithLegacyFallback(BRAND_STORAGE_KEYS.uid.current, BRAND_STORAGE_KEYS.uid.legacy);
      if (!uid) {
        uid = 'usr_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem(BRAND_STORAGE_KEYS.uid.current, uid);
      }
      return uid;
    }
    return 'usr_guest';
  };

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    getValues,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<FormInput>({
    resolver: zodResolver(formSchema),
    defaultValues,
    // 未入力の必須項目は、欄を離れた時点でその場に案内する
    mode: 'onTouched',
  });

  const hasSpouse = watch('has_spouse');
  const [useSeparateContact, setUseSeparateContact] = useState(false);
  const [openKana, setOpenKana] = useState(false);
  const [openAddress, setOpenAddress] = useState(false);
  const [openFamily, setOpenFamily] = useState(false);
  const [zipStatus, setZipStatus] = useState<'idle' | 'loading' | 'notfound' | 'error'>('idle');
  const [autoFilled, setAutoFilled] = useState(false);
  const lastLookedUp = useRef('');

  useEffect(() => {
    const resumeId = ensureResumeId();

    if (!resumeId) return;
    if (hasPendingResumeSave(resumeId)) {
      void retryPendingResumeSave(resumeId);
    }

    const loadResume = async () => {
      try {
        const data = await loadResumeResource(resumeId, 'profile');
        if (!data.resume) return;

        const resume = data.resume;
        reset({
          ...defaultValues,
          resume_id: resume.resume_id,
          last_name_kanji: resume.last_name_kanji ?? '',
          first_name_kanji: resume.first_name_kanji ?? '',
          last_name_kana: resume.last_name_kana ?? '',
          first_name_kana: resume.first_name_kana ?? '',
          dob_year: resume.dob_year,
          dob_month: resume.dob_month,
          dob_day: resume.dob_day,
          gender: resume.gender ?? defaultValues.gender ?? '男性',
          postal_code: resume.postal_code ?? '',
          address_prefecture: resume.address_prefecture ?? '',
          address_city: resume.address_city ?? '',
          address_line1: resume.address_line1 ?? '',
          address_line2: resume.address_line2 ?? '',
          phone_number: resume.phone_number ?? '',
          dependents_count: resume.dependents_count ?? '',
          has_spouse: resume.has_spouse ?? false,
          spouse_is_dependent: resume.spouse_is_dependent ?? false,
          email: resume.email ?? '',
          contactAddress: resume.contactAddress ?? '',
          contactPhone: resume.contactPhone ?? '',
          contactEmail: resume.contactEmail ?? '',
        });

        const hasSeparateContact =
          !!resume.contactAddress?.trim() ||
          !!resume.contactPhone?.trim() ||
          !!resume.contactEmail?.trim();
        setUseSeparateContact(hasSeparateContact);
      } catch (error) {
        console.error('Failed to load resume', error);
      }
    };

    loadResume();
  }, [reset]);

  const handleSeparateContactChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const enabled = event.target.checked;
    setUseSeparateContact(enabled);

    if (!enabled) {
      setValue('contactAddress', '');
      setValue('contactPhone', '');
      setValue('contactEmail', '');
    }
  };

  const lookupPostalCode = async (raw: string) => {
    if (!isCompletePostalCode(raw)) {
      setZipStatus('idle');
      return;
    }
    const code = normalizePostalCode(raw);
    if (code === lastLookedUp.current) return;
    lastLookedUp.current = code;
    setZipStatus('loading');

    try {
      const res = await fetch('/api/data/zipcode?code=' + code);
      if (lastLookedUp.current !== code) return;
      if (res.status === 404) {
        setZipStatus('notfound');
        return;
      }
      if (!res.ok) throw new Error('lookup failed');

      const data = (await res.json()) as { prefecture: string; city: string; towns: string[] };
      setValue('address_prefecture', data.prefecture, { shouldValidate: true });
      setValue('address_city', data.city, { shouldValidate: true });
      // 町域が一意に決まる場合のみ番地欄の先頭へ補完する(既入力は上書きしない)
      if (data.towns.length === 1 && !getValues('address_line1')?.trim()) {
        setValue('address_line1', data.towns[0], { shouldValidate: true });
      }
      setZipStatus('idle');
      setAutoFilled(true);
      setTimeout(() => setAutoFilled(false), 1600);
      setFocus('address_line1');
    } catch {
      if (lastLookedUp.current === code) setZipStatus('error');
    }
  };

  const onInvalid = (invalid: FieldErrors<FormInput>) => {
    const has = (fields: readonly string[]) => fields.some((field) => field in invalid);
    if (has(kanaFields)) setOpenKana(true);
    if (has(addressFields)) setOpenAddress(true);
    if (has(familyFields)) setOpenFamily(true);
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };

  const onSubmit: SubmitHandler<FormInput> = (data) => {
    const resumeId = ensureResumeId();
    const payload = {
      ...data,
      resume_id: resumeId,
      user_id: getUserId(),
      title: `${data.last_name_kanji}さんの履歴書`,
    };

    saveResumeInBackground('POST', payload);
    router.push('/resume/2');
  };

  return (
    <div className="lx">
      <PageIntro
        eyebrow="Step 01 — Profile"
        title="お名前と生年月日"
        description="必須項目を先に入力します。ふりがなや住所などは、必要に応じて開いて入力してください。"
      />

      <form id="resume-step1" onSubmit={handleSubmit(onSubmit, onInvalid)} className="@container space-y-12" noValidate>
        <FormSection index={0} title="お名前（必須）">
          <div className="grid grid-cols-1 gap-x-3 @md:grid-cols-2">
            <Input
              label="姓（必須）"
              {...register('last_name_kanji')}
              error={errors.last_name_kanji?.message}
              placeholder="山田"
              autoComplete="family-name"
            />
            <Input
              label="名（必須）"
              {...register('first_name_kanji')}
              error={errors.first_name_kanji?.message}
              placeholder="太郎"
              autoComplete="given-name"
            />
          </div>
        </FormSection>

        <FormSection index={1} title="生年月日（必須）">
          <fieldset>
            <legend className="mb-1 block text-sm font-medium text-gray-700">生年月日</legend>
            <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2 tabular-nums">
              <Input
                type="number"
                inputMode="numeric"
                aria-label="生年（年）"
                suffix="年"
                containerClassName="mb-0"
                {...register('dob_year', { valueAsNumber: true })}
              />
              <Input
                type="number"
                inputMode="numeric"
                aria-label="生月（月）"
                suffix="月"
                containerClassName="mb-0"
                {...register('dob_month', { valueAsNumber: true })}
              />
              <Input
                type="number"
                inputMode="numeric"
                aria-label="生日（日）"
                suffix="日"
                containerClassName="mb-0"
                {...register('dob_day', { valueAsNumber: true })}
              />
            </div>
            {(errors.dob_year || errors.dob_month || errors.dob_day) && (
              <p className="mt-1 text-sm text-red-600">
                {errors.dob_year
                  ? '年は西暦4桁で入力してください（例：1999）'
                  : errors.dob_month
                    ? '月は1〜12で入力してください'
                    : '日は1〜31で入力してください'}
              </p>
            )}
          </fieldset>
        </FormSection>

        <FormSection index={2} title="そのほかの項目">
          <p className="-mt-2 text-xs leading-relaxed text-gray-500">
            閉じても入力した内容は消えません。
          </p>
          <div className="space-y-3">
            <Disclosure title="ふりがな・性別" badge="任意" open={openKana} onOpenChange={setOpenKana}>
              <div className="grid grid-cols-1 gap-x-3 @md:grid-cols-2">
                <Input
                  label="姓（カナ）"
                  {...register('last_name_kana')}
                  error={errors.last_name_kana?.message}
                  placeholder="ヤマダ"
                />
                <Input
                  label="名（カナ）"
                  {...register('first_name_kana')}
                  error={errors.first_name_kana?.message}
                  placeholder="タロウ"
                />
              </div>
              <Select label="性別" containerClassName="mb-0" {...register('gender')}>
                <option value="男性">男性</option>
                <option value="女性">女性</option>
                <option value="その他">その他</option>
              </Select>
            </Disclosure>

            <Disclosure title="住所・連絡先" badge="任意" open={openAddress} onOpenChange={setOpenAddress}>
              <div className="grid grid-cols-1 gap-x-3 @md:grid-cols-2">
                <Input
                  label="郵便番号"
                  {...register('postal_code', {
                    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void lookupPostalCode(e.target.value),
                  })}
                  loading={zipStatus === 'loading'}
                  error={
                    errors.postal_code?.message ??
                    (zipStatus === 'notfound'
                      ? '該当する住所が見つかりません。手入力してください'
                      : zipStatus === 'error'
                        ? '住所を取得できませんでした。手入力してください'
                        : undefined)
                  }
                  hint="7桁を入力すると住所が自動入力されます"
                  placeholder="0600001"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={8}
                />
                <Input
                  label="都道府県"
                  {...register('address_prefecture')}
                  error={errors.address_prefecture?.message}
                  placeholder="北海道"
                  autoComplete="address-level1"
                  className={autoFilled ? 'lx-autofill' : ''}
                />
              </div>

              <div className="grid grid-cols-1 gap-x-3 @md:grid-cols-2">
                <Input
                  label="市区町村"
                  {...register('address_city')}
                  error={errors.address_city?.message}
                  placeholder="札幌市中央区"
                  autoComplete="address-level2"
                  className={autoFilled ? 'lx-autofill' : ''}
                />
                <Input
                  label="番地・建物名"
                  {...register('address_line1')}
                  error={errors.address_line1?.message}
                  placeholder="北1条西3丁目 ○○ビル 5F"
                  autoComplete="address-line1"
                />
              </div>

              <Input
                label="建物名・部屋番号など"
                {...register('address_line2')}
                error={errors.address_line2?.message}
                placeholder="101号室"
                autoComplete="address-line2"
              />

              <div className="grid grid-cols-1 gap-x-3 @md:grid-cols-2">
                <Input
                  label="メールアドレス"
                  {...register('email')}
                  error={errors.email?.message}
                  placeholder="example@mail.com"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                />
                <Input
                  label="電話番号"
                  {...register('phone_number')}
                  error={errors.phone_number?.message}
                  placeholder="09012345678"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                />
              </div>

              <div className="space-y-3">
                <label className="flex min-h-[44px] items-center gap-2 text-sm font-medium text-gray-700">
                  <input
                    type="checkbox"
                    id="use_separate_contact"
                    checked={useSeparateContact}
                    onChange={handleSeparateContactChange}
                  />
                  現住所と異なる連絡先を登録する
                </label>

                {useSeparateContact && (
                  <div className="lx-expand space-y-3 rounded-md border border-gray-200 bg-gray-50 p-4">
                    <Textarea
                      label="連絡先住所"
                      rows={3}
                      {...register('contactAddress')}
                      error={errors.contactAddress?.message}
                    />

                    <Input
                      label="連絡先電話番号"
                      {...register('contactPhone')}
                      error={errors.contactPhone?.message}
                      placeholder="0312345678"
                    />

                    <Input
                      label="連絡先メールアドレス"
                      {...register('contactEmail')}
                      error={errors.contactEmail?.message}
                      placeholder="contact@example.com"
                      type="email"
                    />
                  </div>
                )}
              </div>
            </Disclosure>

            <Disclosure title="家族・扶養" badge="任意" open={openFamily} onOpenChange={setOpenFamily}>
              <Select label="扶養家族数（配偶者を除く）" {...register('dependents_count')}>
                <option value="">選択してください</option>
                <option value="0">0</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
                <option value="5+">5+</option>
              </Select>

              <div className="space-y-1">
                <label className="flex min-h-[44px] items-center gap-2 text-sm">
                  <input type="checkbox" id="has_spouse" {...register('has_spouse')} />
                  配偶者の有無
                </label>
                <label
                  className={`flex min-h-[44px] items-center gap-2 text-sm transition-colors duration-300 ${!hasSpouse ? 'text-gray-400' : ''}`}
                >
                  <input
                    type="checkbox"
                    id="spouse_is_dependent"
                    {...register('spouse_is_dependent')}
                    disabled={!hasSpouse}
                  />
                  配偶者を扶養に入れている
                </label>
              </div>
            </Disclosure>
          </div>
        </FormSection>
      </form>

      <StepActionBar
        onBack={() => router.push('/')}
        primary={{ label: '就業状況へ', type: 'submit', form: 'resume-step1', loading: isSubmitting }}
      />
    </div>
  );
}
