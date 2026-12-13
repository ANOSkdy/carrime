import 'server-only';

import { Resend } from 'resend';

export type ConsultRequest = {
  resumeId: string;
  requestId: string;
  topics: string[];
  contactMethod: string;
  timeSlot: string;
  documents: string[];
};

const requiredEnv = (key: string) => {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
};

/**
 * 転職相談の申込を運営担当へ通知する。
 * メール本文には氏名や連絡先を書かず、CRM の詳細画面へのリンクだけを載せる。
 * 同じ申込ID は Resend の idempotencyKey で1件にまとめる（連打・再送でも二重にならない）。
 */
export async function sendConsultNotification(request: ConsultRequest): Promise<void> {
  const resend = new Resend(requiredEnv('RESEND_API_KEY'));
  const from = requiredEnv('RESEND_FROM');
  const to = requiredEnv('RESEND_ADMIN_TO');
  const appBaseUrl = requiredEnv('APP_BASE_URL').replace(/\/+$/, '');
  const cc = process.env.RESEND_ADMIN_CC?.trim() || undefined;

  const text = [
    'Carrimeから転職相談の申込がありました。',
    '',
    `相談内容：${request.topics.join('、')}`,
    `希望の連絡方法：${request.contactMethod}`,
    `希望の時間帯：${request.timeSlot}`,
    `共有する書類：${request.documents.length ? request.documents.join('、') : 'なし'}`,
    '',
    '連絡先と書類は、以下のCRM画面で確認してください。',
    `${appBaseUrl}/crm/${encodeURIComponent(request.resumeId)}`,
  ].join('\n');

  const { data, error } = await resend.emails.send(
    { from, to, ...(cc ? { cc } : {}), subject: '転職相談の申込がありました', text },
    { idempotencyKey: `consult:${request.requestId}` },
  );

  if (error) throw new Error(`${error.name ?? 'ResendError'}: ${error.message ?? 'Email delivery failed'}`);
  if (!data?.id) throw new Error('Resend response did not include a valid email ID');
}
