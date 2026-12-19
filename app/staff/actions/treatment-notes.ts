'use server';

import { createServiceClient } from '@/utils/supabase/server';
import { getSession } from '@/utils/auth';

export interface TreatmentNoteRecord {
  gel_color_code: string;
  hair_formula: string;
  allergies: string;
  notes: string;
}

export async function getClientTreatmentNotes(customerPhone: string): Promise<{ success: boolean; data?: TreatmentNoteRecord | null; error?: string }> {
  const session = await getSession();
  if (!session || !['STAFF', 'MANAGER', 'ADMIN'].includes(session.user.role)) {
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
      return { success: false, error: error.message };
    }
    return { success: true, data: data || null };
  } catch (e: unknown) {
    return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
  }
}

export async function upsertClientTreatmentNotes(
  customerPhone: string,
  payload: TreatmentNoteRecord
): Promise<{ success: boolean; error?: string }> {
  const session = await getSession();
  if (!session || !['STAFF', 'MANAGER', 'ADMIN'].includes(session.user.role)) {
    return { success: false, error: 'Unauthorized' };
  }
  const cleanPhone = (customerPhone || '').replace(/\s+/g, '');
  if (!cleanPhone) return { success: false, error: 'Thiếu số điện thoại khách hàng' };

  try {
    const supabase = await createServiceClient();
    const { error } = await supabase
      .from('customer_treatment_notes')
      .upsert(
        {
          customer_phone: cleanPhone,
          gel_color_code: (payload.gel_color_code || '').slice(0, 200),
          hair_formula: (payload.hair_formula || '').slice(0, 500),
          allergies: (payload.allergies || '').slice(0, 300),
          notes: (payload.notes || '').slice(0, 1000),
          updated_by: session.user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'customer_phone' }
      );
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (e: unknown) {
    return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
  }
}
