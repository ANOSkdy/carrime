/**
 * 自己PRのヒアリング（/cv/1）。職種ごとの選択肢を一問ずつ出し、
 * 回答を従来の AiInputData（pr_summary / episode / policy / occupation）に組み立てる。
 * 例文は表示するだけで、本人の回答には自動で混ぜない。
 */
import type { AiInputData } from '@/lib/storage/ai-inputs';

export type HearingCategory = {
  value: string;
  label: string;
  actions: string[];
  example: string;
};

export const NONE = '当てはまるものがない';

export const HEARING_CATEGORIES: HearingCategory[] = [
  {
    value: 'sales', label: '販売',
    actions: ['混雑時に周囲と連携した', '新人に仕事の手順を教えた', '品切れを防ぐ工夫をした', 'お客様に合う商品を提案した', '売場を見やすく整えた'],
    example: '夕方にレジが混んだら応援を頼み、新人に返品の方法を教えました。',
  },
  {
    value: 'service', label: '接客・ホール',
    actions: ['お客様の様子を見て声をかけた', '混雑時に案内の順番を工夫した', 'クレームに落ち着いて対応した', '新人に接客を教えた', 'リピーターを覚えて対応した'],
    example: '待ち時間が長くなりそうなときは、先にお声がけして目安の時間を伝えました。',
  },
  {
    value: 'food', label: '飲食・調理',
    actions: ['ピーク時に段取りを工夫した', '衛生管理を徹底した', '食材のロスを減らした', '新人に調理手順を教えた', 'ホールと厨房で連携した'],
    example: 'ランチ前に仕込みの順番を見直し、提供までの時間を短くしました。',
  },
  {
    value: 'office', label: '事務',
    actions: ['ミスを防ぐ確認方法を作った', '作業の手順を整理した', '期限を守るため優先順位をつけた', '電話や来客に丁寧に対応した', '周りの人の仕事を手伝った'],
    example: '入力のルールを一覧にまとめ、チームで同じ手順で作業できるようにしました。',
  },
  {
    value: 'business', label: '営業',
    actions: ['お客様の困りごとを聞き出した', '提案資料を工夫した', '既存のお客様を定期的にフォローした', '目標に向けて計画を立てた', '社内と調整して対応した'],
    example: '訪問前にお客様の状況を整理し、困りごとに合わせた提案をしました。',
  },
  {
    value: 'factory', label: '製造・軽作業',
    actions: ['作業ミスを減らす工夫をした', '安全に気をつけて作業した', '作業の手順を見直した', '新人に作業を教えた', '決められた数量を時間内に仕上げた'],
    example: '置き場所に目印をつけ、部品の取り違えが起きないようにしました。',
  },
  {
    value: 'other', label: 'その他',
    actions: ['周囲と協力して仕事を進めた', '新しい人に仕事を教えた', '仕事のやり方を工夫した', 'お客様や相手の立場で考えた', '最後まで責任をもって取り組んだ'],
    example: '分からないことはメモにまとめ、次から一人でできるようにしました。',
  },
];

export const SCENES = ['混雑していたとき', '新人が入ったとき', 'お客様や相手が困っていたとき', 'ミスやトラブルが起きたとき', '忙しい時期', '普段の仕事の中で'];

export const VALUES = ['相手の立場で考えること', '正確に仕事をすること', 'チームで協力すること', '時間や期限を守ること', '安全を守ること', '笑顔で接すること'];

export type HearingAnswers = {
  category: string | null;
  occupation: string;
  actions: string[];
  actionsOther: string;
  scenes: string[];
  episode: string;
  values: string[];
  valuesOther: string;
};

export const emptyAnswers: HearingAnswers = {
  category: null, occupation: '', actions: [], actionsOther: '', scenes: [], episode: '', values: [], valuesOther: '',
};

const HEARING_KEY = 'carrime_ai_hearing';

export function loadHearing(): HearingAnswers | null {
  try {
    const raw = localStorage.getItem(HEARING_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    return { ...emptyAnswers, ...data };
  } catch {
    return null;
  }
}

export function saveHearing(answers: HearingAnswers) {
  localStorage.setItem(HEARING_KEY, JSON.stringify(answers));
}

/** 以前の自由記述の回答を、自由入力欄に引き継ぐ */
export function answersFromLegacy(inputs: AiInputData): HearingAnswers {
  return {
    ...emptyAnswers,
    occupation: inputs.occupation ?? '',
    actionsOther: inputs.pr_summary ?? '',
    episode: inputs.episode ?? '',
    valuesOther: inputs.policy ?? '',
  };
}

const picked = (items: string[]) => items.filter((item) => item !== NONE);
const join = (parts: string[]) => parts.map((part) => part.trim()).filter(Boolean).join('\n');

/** 回答を AI 生成の入力に組み立てる。選んだ項目と本人の記述だけを使う */
export function toAiInputs(answers: HearingAnswers): AiInputData {
  const label = HEARING_CATEGORIES.find((item) => item.value === answers.category)?.label;
  const actions = picked(answers.actions);
  const scenes = picked(answers.scenes);
  const values = picked(answers.values);
  return {
    pr_summary: join([actions.length ? `工夫したこと：${actions.join('、')}` : '', answers.actionsOther]),
    episode: join([
      scenes.length ? `場面：${scenes.join('、')}` : '',
      actions.length ? `行動：${actions.join('、')}` : '',
      answers.episode,
    ]),
    policy: join([values.length ? values.join('、') : '', answers.valuesOther]),
    occupation: answers.occupation.trim() || label || '',
  };
}

/** 下書きを作れるだけの回答があるか（エピソードが空だと生成できない） */
export const hasEnoughForDraft = (answers: HearingAnswers) => toAiInputs(answers).episode.trim().length > 0;
