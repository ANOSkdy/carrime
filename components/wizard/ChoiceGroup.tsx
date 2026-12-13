'use client';

import React, { useId } from 'react';

export type ChoiceOption = {
  value: string;
  label: string;
  description?: string;
};

type BaseProps = {
  legend: string;
  /** 見出しの横に添える補足（「必須」「最大3つ」「3件選択中」など） */
  note?: string;
  options: ChoiceOption[];
  /** list: 1行1項目の大きな選択肢 / chips: 横に並ぶ小さな選択肢 */
  layout?: 'list' | 'chips';
  error?: string;
  hideLegend?: boolean;
};

type SingleProps = BaseProps & {
  multiple?: false;
  value: string | null;
  onChange: (value: string) => void;
};

type MultipleProps = BaseProps & {
  multiple: true;
  value: string[];
  onChange: (value: string[]) => void;
  max?: number;
};

const CheckIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4 shrink-0">
    <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * 指で直接選べる選択肢。ネイティブの radio / checkbox を使い、選択中はチェックで示す。
 * 色は既存の blue / gray のみを使う。
 */
export const ChoiceGroup = (props: SingleProps | MultipleProps) => {
  const { legend, note, options, layout = 'chips', error, hideLegend } = props;
  const name = useId();
  const errorId = `${name}-error`;
  const selected = (value: string) =>
    props.multiple ? props.value.includes(value) : props.value === value;
  const atMax = props.multiple && props.max !== undefined && props.value.length >= props.max;

  const toggle = (value: string) => {
    if (props.multiple) {
      if (props.value.includes(value)) props.onChange(props.value.filter((v) => v !== value));
      else if (!atMax) props.onChange([...props.value, value]);
    } else {
      props.onChange(value);
    }
  };

  return (
    <fieldset aria-describedby={error ? errorId : undefined} className="min-w-0">
      <legend className={hideLegend ? 'sr-only' : 'mb-2 flex items-baseline gap-3 text-sm font-semibold text-gray-900'}>
        <span>{legend}</span>
        {note ? <span className="text-xs font-medium text-gray-500">{note}</span> : null}
      </legend>
      <div className={layout === 'list' ? 'space-y-2' : 'flex flex-wrap gap-2'}>
        {options.map((option) => {
          const isOn = selected(option.value);
          const disabled = !isOn && atMax;
          return (
            <label
              key={option.value}
              className={`group relative flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border text-sm transition-colors duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-500 ${
                layout === 'list' ? 'w-full justify-between px-4 py-3' : 'px-4 py-2'
              } ${
                isOn
                  ? 'border-blue-600 bg-blue-50 font-semibold text-blue-800'
                  : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
              } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
            >
              <input
                type={props.multiple ? 'checkbox' : 'radio'}
                name={name}
                value={option.value}
                checked={isOn}
                disabled={disabled}
                onChange={() => toggle(option.value)}
                className="sr-only"
              />
              {layout === 'chips' && isOn ? <CheckIcon /> : null}
              <span className="min-w-0">
                <span className="block">{option.label}</span>
                {option.description ? (
                  <span className="mt-0.5 block text-xs font-normal text-gray-500">{option.description}</span>
                ) : null}
              </span>
              {layout === 'list' ? (
                <span className={isOn ? 'text-blue-700' : 'text-transparent'}>
                  <CheckIcon />
                </span>
              ) : null}
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="mt-2 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
};
