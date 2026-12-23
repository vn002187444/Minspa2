'use server';

import { headers } from 'next/headers';
import { z } from 'zod';
import { createServiceClient } from '@/utils/supabase/server';
import { rateLimit } from '@/lib/rate-limit';

const waitlistSchema = z.object({
  customerName: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(100),
  phone: z.string().trim().min(9, 'Số điện thoại không hợp lệ').max(15),
  desiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ'),
  desiredTime: z.string().regex(/^\d{2}:\d{2}$/, 'Giờ không hợp lệ'),
  serviceIds: z.array(z.string()).default([]),
  staffId: z.string().nullable().optional(),
});

async function getClientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return h.get('x-real-ip')?.trim() || 'unknown';
}

export async function joinWaitlist(input: unknown) {
  const parsed = waitlistSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(', ') };
  }
  const cleanPhone = parsed.data.phone.replace(/\s+/g, '');
  const ip = await getClientIp();
  const [ipRl, phoneRl] = await Promise.all([
    rateLimit(`waitlist:ip:${ip}`, 10, 300),
    rateLimit(`waitlist:phone:${cleanPhone}`, 5, 300),
  ]);
  if (!ipRl.allowed || !phoneRl.allowed) {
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
      return { success: false, error: 'Không thể lưu đăng ký danh sách chờ.' };
    }
    return { success: true, waitlistId: data.id };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Lỗi hệ thống' };
  }
}
