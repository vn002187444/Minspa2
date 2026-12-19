import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/utils/auth';
import { createClient } from '@/utils/supabase/server';

const ALLOWED_ORIGINS = [
  'https://spa.minds.io.vn',
  'https://www.spa.minds.io.vn',
  'https://minhair.vercel.app',
  'http://localhost:3000',
];

function isExactAllowedOrigin(urlStr: string | null): boolean {
  if (!urlStr) return false;
  try {
    const origin = new URL(urlStr).origin;
    return ALLOWED_ORIGINS.includes(origin);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get('origin');
    const referer = req.headers.get('referer');
    const isValidOrigin = isExactAllowedOrigin(origin) || isExactAllowedOrigin(referer);

    if (!isValidOrigin) {
      return NextResponse.json({ error: 'Forbidden: Invalid Origin' }, { status: 403 });
    }

    const { subscription, customerId, phone, bookingCode } = await req.json();

    if (!subscription) {
      return NextResponse.json({ error: 'Subscription object is required' }, { status: 400 });
    }

    const supabase = await createClient();

    // Đối với Nhân viên & Admin: BẮT BUỘC lấy userId từ Session trên Server (chống IDOR mạo danh userId)
    const session = await getSession();
    const targetUserId = session?.user?.id || null;

    let resultError = null;

    if (targetUserId) {
      const { error } = await supabase
        .from('users')
        .update({ notification_token: subscription })
        .eq('id', targetUserId);
      if (error) resultError = error.message;
    } else if (customerId) {
      // Xác thực khách hàng: Bắt buộc cung cấp số điện thoại hoặc mã lịch hẹn để chống IDOR ghi đè token
      const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/\D/g, '') : '';
      const cleanBooking = typeof bookingCode === 'string' ? bookingCode.trim() : '';

      if (!cleanPhone && !cleanBooking) {
        return NextResponse.json(
          { error: 'Yêu cầu số điện thoại (phone) hoặc mã lịch hẹn (bookingCode) để xác thực khách hàng.' },
          { status: 401 }
        );
      }

      let verified = false;
      if (cleanPhone) {
        const { data: customerRecord } = await supabase
          .from('customers')
          .select('id')
          .eq('id', customerId)
          .eq('phone', cleanPhone)
          .maybeSingle();
        verified = Boolean(customerRecord);
      } else if (cleanBooking) {
        const { data: apptRecord } = await supabase
          .from('appointments')
          .select('id')
          .eq('id', cleanBooking)
          .eq('customer_id', customerId)
          .maybeSingle();
        verified = Boolean(apptRecord);
      }

      if (!verified) {
        return NextResponse.json(
          { error: 'Không tìm thấy hồ sơ khách hàng hoặc thông tin xác thực không khớp.' },
          { status: 403 }
        );
      }

      const { error } = await supabase
        .from('customers')
        .update({ notification_token: subscription })
        .eq('id', customerId);
      if (error) resultError = error.message;
    } else {
      return NextResponse.json(
        { error: 'Yêu cầu đăng nhập hoặc cung cấp customerId hợp lệ.' },
        { status: 400 }
      );
    }

    if (!resultError) {
      return NextResponse.json({ success: true });
    } else {
      return NextResponse.json({ error: resultError }, { status: 400 });
    }
  } catch (error: unknown) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
  }
}

