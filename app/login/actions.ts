'use server'

import { z } from 'zod';
import { headers } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { createSession } from '@/utils/auth';
import { verifyPassword } from '@/lib/password';
import { rateLimit } from '@/lib/rate-limit';

const loginSchema = z.object({
  username: z.string().min(1, 'Vui lòng nhập tên đăng nhập').max(50),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu').max(100),
});

async function doLogin(username: string, password: string): Promise<string> {
  const supabase = await createClient();

  const { data: user, error } = await supabase
    .from('users')
    .select('id, role, username, password_hash, full_name, is_active')
    .ilike('username', username)
    .single();

  if (error || !user) {
    // Diagnostic log (server-only): phân biệt RLS/key thiếu vs sai credentials.
    // Không trả chi tiết cho client để tránh lộ thông tin.
    console.error('[AUTH] users query failed:', {
      code: (error as { code?: string } | null)?.code ?? null,
      message: error instanceof Error ? error.message : String(error ?? 'no-user-row'),
      hint: 'If code=PGRST116 or empty with anon key → missing service-role key or RLS block',
    });
    throw new Error('Sai tên đăng nhập hoặc mật khẩu');
  }

  if (user.is_active === false) {
    throw new Error('Tài khoản đã bị vô hiệu hóa');
  }

  const userRoleNormalized = (user.role || '').trim().toUpperCase();
  const isPasswordCorrect = await verifyPassword(password, user.password_hash);

  if (!isPasswordCorrect) {
    throw new Error('Sai tên đăng nhập hoặc mật khẩu');
  }

  await createSession({ id: user.id, role: userRoleNormalized, username: user.username });

  return (userRoleNormalized === 'ADMIN' || userRoleNormalized === 'MANAGER') ? '/admin' : '/staff';
}

export async function loginWithPin(pin: string) {
  try {
    const normPin = pin.trim();

    const headerList = await headers();
    const ip =
      headerList.get('cf-connecting-ip') ||
      headerList.get('x-real-ip') ||
      headerList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';

    // Giới hạn nghiêm ngặt 3 lần thử / 5 phút (chống brute-force PIN)
    const rl = await rateLimit(`login:pin:${ip}`, 3, 300);
    if (!rl.allowed) {
      return { success: false, message: 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút.' };
    }

    const supabase = await createClient();
    
    // Custom PIN logic
    const { data: users, error } = await supabase
      .from('users')
      .select('id, role, username, pin_hash, is_active')
      .eq('is_active', true)
      .not('pin_hash', 'is', null);

    if (!error && users && users.length > 0) {
      for (const u of users) {
        if (u.pin_hash && await verifyPassword(normPin, u.pin_hash)) {
          const userRoleNormalized = (u.role || '').trim().toUpperCase();

          // BẢO VỆ ĐẶC QUYỀN: Tài khoản ADMIN / MANAGER bắt buộc đăng nhập bằng Mật khẩu chuẩn, cấm dùng PIN ngắn
          if (userRoleNormalized === 'ADMIN' || userRoleNormalized === 'MANAGER') {
            return {
              success: false,
              message: 'Tài khoản Quản lý / Admin bắt buộc đăng nhập bằng Tên đăng nhập và Mật khẩu đầy đủ.'
            };
          }

          await createSession({ id: u.id, role: userRoleNormalized, username: u.username });
          const dest = '/staff';
          return { success: true, redirect: dest, redirectUrl: dest };
        }
      }
    }

    return { success: false, message: 'Mã PIN không chính xác hoặc chưa được thiết lập' };
  } catch (error) {
    if (error instanceof Error && 'digest' in error && typeof (error as any).digest === 'string' && (error as any).digest.startsWith('NEXT_REDIRECT')) {
      throw error;
    }
    return { success: false, message: error instanceof Error ? error.message : 'Hệ thống đang gặp sự cố kết nối, vui lòng thử lại sau.' };
  }
}

export async function loginUser(prevState: unknown, formData: FormData) {
  try {
    const raw = {
      username: formData.get('username'),
      password: formData.get('password'),
    };

    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      return { success: false, message: parsed.error.issues[0].message };
    }

    const { username, password } = parsed.data;
    const normUsername = username.trim().toLowerCase();
    const normPassword = password.trim();

    const headerList = await headers();
    const ip = headerList.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

    const rl = await rateLimit(`login:${ip}`, 5, 60);
    if (!rl.allowed) {
      return { success: false, message: 'Quá nhiều lần thử. Vui lòng thử lại sau 60 giây.' };
    }

    const dest = await doLogin(normUsername, normPassword);
    return { success: true, redirect: dest, redirectUrl: dest };
  } catch (error) {
    if (error instanceof Error && 'digest' in error && typeof (error as any).digest === 'string' && (error as any).digest.startsWith('NEXT_REDIRECT')) {
      throw error;
    }
    return { success: false, message: error instanceof Error ? error.message : 'Hệ thống đang gặp sự cố kết nối, vui lòng thử lại sau.' };
  }
}
