import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getResumeProfile } from '@/lib/db/resume';
import { sendConsultNotification } from '@/lib/email/consult-notification';
import {
  CONSULT_CONTACT_METHODS,
  CONSULT_DOCUMENTS,
  CONSULT_ENABLED,
  CONSULT_TIME_SLOTS,
  CONSULT_TOPICS,
} from '@/lib/consult/config';

export const runtime = 'nodejs';

const ConsultSchema = z.object({
  resume_id: z.string().min(1).max(200),
  // 画面で一度だけ作る申込ID。同じIDの再送は1件として扱う
  request_id: z.string().uuid(),
  topics: z.array(z.enum(CONSULT_TOPICS)).min(1),
  contact_method: z.enum(CONSULT_CONTACT_METHODS),
  time_slot: z.enum(CONSULT_TIME_SLOTS),
  documents: z.array(z.enum(CONSULT_DOCUMENTS)),
});

export async function POST(request: Request) {
  const correlationId = randomUUID();
  const reply = (body: Record<string, unknown>, status: number) =>
    NextResponse.json({ ...body, correlationId }, { status, headers: { 'Cache-Control': 'private, no-store' } });

  if (!CONSULT_ENABLED) return reply({ error: '現在、転職相談の受付を停止しています。' }, 503);

  let parsed;
  try {
    parsed = ConsultSchema.safeParse(await request.json());
  } catch {
    return reply({ error: '入力内容を確認してください。' }, 400);
  }
  if (!parsed.success) return reply({ error: '入力内容を確認してください。' }, 400);
  const body = parsed.data;

  try {
    const profile = await getResumeProfile(body.resume_id);
    if (!profile) return reply({ error: '書類が見つかりませんでした。作成した端末から申し込んでください。' }, 404);
    const contact = body.contact_method === 'メール'
      ? profile.resume.contactEmail || profile.resume.email
      : profile.resume.contactPhone || profile.resume.phone_number;
    if (!contact) return reply({ error: `${body.contact_method}の連絡先が登録されていません。基本情報の画面で入力してください。` }, 422);

    await sendConsultNotification({
      resumeId: profile.resume.resume_id ?? body.resume_id,
      requestId: body.request_id,
      topics: body.topics,
      contactMethod: body.contact_method,
      timeSlot: body.time_slot,
      documents: body.documents,
    });
    return reply({ ok: true }, 200);
  } catch (error) {
    console.error('Consult request failed', { correlationId, message: error instanceof Error ? error.message : 'Unexpected error' });
    return reply({ error: '申込を送信できませんでした。時間をおいてもう一度お試しください。' }, 500);
  }
}
