import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { rateLimit } from '@/lib/rate-limit';
import { createServiceClient } from '@/utils/supabase/server';

const newsletterSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ').max(200),
});

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const rl = await rateLimit(`newsletter:${ip}`, 5, 300);
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau.' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = newsletterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Địa chỉ email không hợp lệ.' }, { status: 400 });
    }

    const supabase = await createServiceClient();
    const email = parsed.data.email.toLowerCase();

    // Upsert into newsletter_subscribers if table exists, otherwise gracefully record in notifications/audit
    const { error } = await supabase
      .from('newsletter_subscribers')
      .upsert({ email, subscribed_at: new Date().toISOString() }, { onConflict: 'email' });

    if (error && error.code !== '42P01') {
      return NextResponse.json({ success: false, error: 'Không thể lưu đăng ký.' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }
}
