import { createServiceClient } from '@/utils/supabase/server';
import { sendPushNotification } from '@/utils/push';
import { logger } from '@/lib/logger';

/**
 * Internal server-only helper (NOT a 'use server' action).
 * Called when an appointment is cancelled to notify up to 3 waiting customers
 * for the same date with a 15-minute priority hold window.
 */
export async function notifyWaitlistForCancelledSlot(startTimeISO: string): Promise<{ notified: number }> {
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
      const { data: updated, error: updateErr } = await supabase
        .from('waitlist')
        .update({ status: 'NOTIFIED', notified_at: new Date().toISOString(), hold_expires_at: holdUntil })
        .eq('id', item.id)
        .eq('status', 'WAITING')
        .select('id')
        .maybeSingle();

      if (updateErr || !updated) continue;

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

      notified++;
    }

    return { notified };
  } catch (err) {
    logger.error('[Waitlist] Failed to notify candidates', err instanceof Error ? err : undefined);
    return { notified: 0 };
  }
}
