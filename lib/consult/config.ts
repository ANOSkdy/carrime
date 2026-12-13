/**
 * 転職相談の受付（作成完了画面の相談入口・/consult・/api/consult）。
 * 受付を止めるときは NEXT_PUBLIC_CONSULT_ENABLED=false を設定する（書類の取得には影響しない）。
 */
export const CONSULT_ENABLED = process.env.NEXT_PUBLIC_CONSULT_ENABLED !== 'false';

export const CONSULT_TOPICS = ['書類の添削', '求人紹介', '転職全般'] as const;
export const CONSULT_CONTACT_METHODS = ['メール', '電話'] as const;
export const CONSULT_TIME_SLOTS = ['平日 日中', '平日 18時以降', '土日祝', 'いつでも'] as const;
export const CONSULT_DOCUMENTS = ['履歴書', '職務経歴書'] as const;

/** 相談の共有先として画面に表示する名称 */
export const CONSULT_RECIPIENT = '株式会社ROBINSON の転職支援担当';
