/**
 * 職歴の「担当業務」の選択肢と、業務内容（description）への保存形式。
 * 列を増やさず、選んだ業務は「・業務名」の行、自由記述はその後ろに続けて保存する。
 */

export type JobCategory = {
  value: string;
  label: string;
  tasks: string[];
};

export const JOB_CATEGORIES: JobCategory[] = [
  { value: 'sales', label: '販売', tasks: ['接客販売', 'レジ対応', '品出し', '在庫管理', '発注業務', '新人教育', '売場づくり', 'シフト管理'] },
  { value: 'service', label: '接客・ホール', tasks: ['接客対応', 'ご案内・予約受付', 'レジ・会計', '電話対応', 'クレーム対応', '新人教育', '清掃・衛生管理', 'シフト管理'] },
  { value: 'food', label: '飲食・調理', tasks: ['調理', '仕込み', 'ホール接客', 'レジ対応', '食材の発注', '衛生管理', '新人教育', 'メニュー提案'] },
  { value: 'office', label: '事務', tasks: ['データ入力', '電話・メール対応', '書類作成', '請求書・伝票処理', 'ファイリング', '来客対応', 'スケジュール調整', '備品管理'] },
  { value: 'business', label: '営業', tasks: ['新規開拓', '既存顧客フォロー', '提案資料作成', '見積・契約業務', '売上管理', '商談', 'アフターフォロー', '後輩の指導'] },
  { value: 'factory', label: '製造・軽作業', tasks: ['機械操作', '検査・品質チェック', '梱包・出荷', 'ピッキング', '在庫管理', '日報記録', '5S活動', '新人教育'] },
];

const BULLET = '・';

export function composeDescription(tasks: string[], freeText: string): string {
  const lines = tasks.map((task) => `${BULLET}${task}`);
  const free = freeText.trim();
  return [...lines, ...(free ? [free] : [])].join('\n');
}

const allTasks = new Set(JOB_CATEGORIES.flatMap((category) => category.tasks));

/** 保存済みの業務内容を、選択した業務と自由記述に分ける。選択肢にない行はすべて自由記述に残す */
export function parseDescription(description: string | null | undefined): { tasks: string[]; freeText: string } {
  const tasks: string[] = [];
  const rest: string[] = [];
  for (const line of (description ?? '').split(/\r?\n/)) {
    const label = line.startsWith(BULLET) ? line.slice(BULLET.length).trim() : '';
    if (label && allTasks.has(label) && !tasks.includes(label)) tasks.push(label);
    else rest.push(line);
  }
  return { tasks, freeText: rest.join('\n').trim() };
}

/** 選んだ業務からいちばん当てはまる職種を推定する（編集を開いたときの初期表示用） */
export function guessCategory(tasks: string[]): string | null {
  let best: { value: string; hits: number } | null = null;
  for (const category of JOB_CATEGORIES) {
    const hits = tasks.filter((task) => category.tasks.includes(task)).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { value: category.value, hits };
  }
  return best?.value ?? null;
}
