'use server';

import { z } from 'zod';
import { createServiceClient } from '@/utils/supabase/server';
import { rateLimit } from '@/lib/rate-limit';
import { sendPushNotification } from '@/utils/push';
import { logger } from '@/lib/logger';

const waitlistSchema = z.object({
  customerName: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(100),
  phone: z.string().trim().min(9, 'Số điện thoại không hợp lệ').max(15),
  desiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ'),
  desiredTime: z.string().regex(/^\d{2}:\d{2}$/, 'Giờ không hợp lệ'),
  serviceIds: z.array(z.string()).default([]),
  staffId: z.string().nullable().optional(),
});

export async function joinWaitlist(input: unknown) {
  const parsed = waitlistSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(', ') };
  }
  const cleanPhone = parsed.data.phone.replace(/\s+/g, '');
  const rl = await rateLimit(`waitlist:${cleanPhone}`, 5, 300);
  if (!rl.allowed) {
    return { success: false, error: 'Bạn đã đăng ký danh sách chờ gần đây. Vui lòng thử lại sau ít phút.' };
  }

  try {
    const supabase = await createServiceClient();
    const { data, error } = await supabase
      .from('waitlist')
      .insert({
        customer_name: parsed.data.customerName,
        phone: cleanPhone,
        desired_date: parsed.data.desiredDate,
        desired_time: parsed.data.desiredTime,
        service_ids: parsed.data.serviceIds,
        staff_id: parsed.data.staffId || null,
        status: 'WAITING',
      })
      .select('id')
      .single();

    if (error) {
      return { success: false, error: 'Không thể lưu đăng ký danh sách chờ: ' + error.message };
    }
    return { success: true, waitlistId: data.id };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Lỗi hệ thống' };
  }
}

/**
 * Called automatically when an appointment is cancelled.
 * Notifies up to 3 waiting customers for the same date with a 15-minute hold window.
 */
export async function notifyWaitlistForCancelledSlot(startTimeISO: string) {
  try {
    const supabase = await createServiceClient();
    const dateStr = new Date(startTimeISO).toISOString().split('T')[0];
    const timeStr = new Date(startTimeISO).toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
    });

    const { data: candidates } = await supabase
      .from('waitlist')
      .select('id, customer_name, phone, desired_time')
      .eq('desired_date', dateStr)
      .eq('status', 'WAITING')
      .order('created_at', { ascending: true })
      .limit(3);

    if (!candidates || candidates.length === 0) return { notified: 0 };

    const holdUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    let notified = 0;

    for (const item of candidates) {
      const { data: cust } = await supabase
        .from('customers')
        .select('id')
        .eq('phone', item.phone)
        .maybeSingle();

      if (cust?.id) {
        await sendPushNotification(
          cust.id,
          'Có khung giờ trống vừa mở! ⚡',
          `Khung giờ ${timeStr} ngày ${dateStr} tại Min Nail & Hair vừa có chỗ trống. Giữ chỗ ưu tiên trong 15 phút!`,
          `/booking?date=${dateStr}&time=${timeStr}`
        ).catch((e) => logger.error('[Waitlist] Push failed', e));
      }

      await supabase
        .from('waitlist')
        .update({ status: 'NOTIFIED', notified_at: new Date().toISOString(), hold_expires_at: holdUntil })
        .eq('id', item.id);
      notified++;
    }

    return { notified };
  } catch (err) {
    logger.error('[Waitlist] Failed to notify candidates', err instanceof Error ? err : undefined);
    return { notified: 0 };
  }
}
