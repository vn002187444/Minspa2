'use server';

import { z } from 'zod';
import { createServiceClient } from '@/utils/supabase/server';
import { getSession } from '@/utils/auth';

const ALLOWED_ROLES = new Set(['STAFF', 'MANAGER', 'ADMIN']);

const treatmentNoteSchema = z.object({
  gel_color_code: z.string().trim().max(200).default(''),
  hair_formula: z.string().trim().max(500).default(''),
  allergies: z.string().trim().max(300).default(''),
  notes: z.string().trim().max(1000).default(''),
});

export interface TreatmentNoteRecord {
  gel_color_code: string;
  hair_formula: string;
  allergies: string;
  notes: string;
}

export async function getClientTreatmentNotes(customerPhone: string): Promise<{ success: boolean; data?: TreatmentNoteRecord | null; error?: string }> {
  const session = await getSession();
  const role = String((session?.user as { role?: string } | undefined)?.role || '').toUpperCase();
  if (!session || !ALLOWED_ROLES.has(role)) {
    return { success: false, error: 'Unauthorized' };
  }
  const cleanPhone = (customerPhone || '').replace(/\s+/g, '');
  if (!cleanPhone) return { success: true, data: null };

  try {
    const supabase = await createServiceClient();
    const { data, error } = await supabase
      .from('customer_treatment_notes')
      .select('gel_color_code, hair_formula, allergies, notes')
      .eq('customer_phone', cleanPhone)
      .maybeSingle();
    if (error && error.code !== '42P01') {
      console.error('[TREATMENT_NOTES] Fetch failed:', error);
      return { success: false, error: 'Không thể tải ghi chú liệu trình.' };
    }
    return { success: true, data: data || null };
  } catch (e: unknown) {
    console.error('[TREATMENT_NOTES] Unexpected fetch error:', e);
    return { success: false, error: 'Lỗi hệ thống' };
  }
}

export async function upsertClientTreatmentNotes(
  customerPhone: string,
  payload: TreatmentNoteRecord
): Promise<{ success: boolean; error?: string }> {
  const session = await getSession();
  const user = session?.user as { id?: string; role?: string } | undefined;
  const role = String(user?.role || '').toUpperCase();
  if (!user || !ALLOWED_ROLES.has(role)) {
    return { success: false, error: 'Unauthorized' };
  }
  const cleanPhone = (customerPhone || '').replace(/\s+/g, '');
  if (!cleanPhone || cleanPhone.length < 9 || cleanPhone.length > 15) {
    return { success: false, error: 'Số điện thoại khách hàng không hợp lệ' };
  }

  const parsed = treatmentNoteSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, error: 'Dữ liệu ghi chú liệu trình không hợp lệ' };
  }

  try {
    const supabase = await createServiceClient();
    const { data: before } = await supabase
      .from('customer_treatment_notes')
      .select('allergies')
      .eq('customer_phone', cleanPhone)
      .maybeSingle();

    const { error } = await supabase
      .from('customer_treatment_notes')
      .upsert(
        {
          customer_phone: cleanPhone,
          gel_color_code: parsed.data.gel_color_code,
          hair_formula: parsed.data.hair_formula,
          allergies: parsed.data.allergies,
          notes: parsed.data.notes,
          updated_by: user.id ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'customer_phone' }
      );
    if (error) {
      console.error('[TREATMENT_NOTES] Upsert failed:', error);
      return { success: false, error: 'Không thể lưu ghi chú liệu trình.' };
    }

    if ((before?.allergies ?? '') !== parsed.data.allergies && user.id) {
      const { error: auditErr } = await supabase.from('audit_logs').insert({
        user_id: user.id,
        action: 'UPDATE_CUSTOMER_ALLERGIES',
        details: JSON.stringify({
          phoneSuffix: cleanPhone.slice(-4),
          previous: before?.allergies ?? null,
          next: parsed.data.allergies,
        }),
      });
      if (auditErr) {
        console.error('[AUDIT] Failed to log allergies update:', auditErr);
      }
    }

    return { success: true };
  } catch (e: unknown) {
    console.error('[TREATMENT_NOTES] Unexpected upsert error:', e);
    return { success: false, error: 'Lỗi hệ thống' };
  }
}
