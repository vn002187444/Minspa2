import { createClient as createRealClient } from '@supabase/supabase-js';

const SUPABASE_FETCH_TIMEOUT_MS = 8000;

async function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(SUPABASE_FETCH_TIMEOUT_MS);
  const signal = init?.signal
    ? AbortSignal.any([init.signal, timeoutSignal])
    : timeoutSignal;
  return fetch(input, { ...init, signal });
}

const realClientCache = new Map<string, ReturnType<typeof createRealClient<any>>>();

function getCachedRealClient(supabaseUrl: string, supabaseKey: string) {
  const cacheKey = `${supabaseUrl}::${supabaseKey}`;
  let client = realClientCache.get(cacheKey);
  if (!client) {
    client = createRealClient<any>(supabaseUrl, supabaseKey, {
      global: { fetch: fetchWithTimeout },
    });
    realClientCache.set(cacheKey, client);
  }
  return client;
}

function buildClient(supabaseUrl: string, supabaseKey: string) {
  const client = getCachedRealClient(supabaseUrl, supabaseKey);

  // Override auth.getUser to resolve from our custom JWT cookie session,
  // since we manage users via a custom `users` table, not Supabase Auth.
  client.auth.getUser = async () => {
    try {
      const { cookies } = await import('next/headers');
      const cookieStore = await cookies();
      const session = cookieStore.get('session')?.value;
      if (session) {
        const { decrypt } = await import('@/utils/auth');
        const parsed = await decrypt(session);
        if (parsed && parsed.user) {
          return { data: { user: parsed.user }, error: null } as any;
        }
      }
    } catch (e) {
      // Session cookie not available (e.g. called outside request context)
    }
    return { data: { user: null }, error: null } as any;
  };

  return client;
}

function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL is missing. Set it in .env.');
  return url;
}

/**
 * Privileged client — uses SERVICE_ROLE_KEY (or new-format SUPABASE_SECRET_KEY), BYPASSES RLS.
 * Chỉ dùng cho: cron jobs, admin actions, login flow.
 * Không dùng cho queries thường của user (sẽ bỏ qua RLS).
 */
export const createServiceClient = async () => {
  const supabaseUrl = getSupabaseUrl();
  // NOTE: Supabase hiện cấp key mới dạng sb_secret_* qua SUPABASE_SECRET_KEY.
  // Vercel có thể chỉ set 1 trong 2 biến → chấp nhận cả hai để login không
  // rơi vào anon key (bị RLS chặn bảng users → query trả rỗng → "Sai mật khẩu").
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!serviceKey) {
    const msg =
      '[SUPABASE] SUPABASE_SERVICE_ROLE_KEY/SUPABASE_SECRET_KEY is missing. ' +
      'Fail-closed: refusing to fall back to ANON_KEY for privileged server operations.';
    if (process.env.NODE_ENV === 'production') {
      throw new Error(msg);
    }
    console.warn(msg + ' (dev fallback only)');
  }
  const supabaseKey = serviceKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseKey) {
    throw new Error(
      'Neither SUPABASE_SERVICE_ROLE_KEY/SUPABASE_SECRET_KEY nor NEXT_PUBLIC_SUPABASE_ANON_KEY is set.'
    );
  }
  return buildClient(supabaseUrl, supabaseKey);
};

/**
 * RLS-respecting client — uses ANON_KEY, tôn trọng RLS policies.
 * Dùng cho: queries thường (customers, appointments, notifications).
 * Cần bật RLS + tạo policies cho các bảng có PII.
 */
export const createAnonClient = async () => {
  const supabaseUrl = getSupabaseUrl();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!anonKey) throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY is missing. Set it in .env.');
  return buildClient(supabaseUrl, anonKey);
};

/**
 * @deprecated Dùng createServiceClient hoặc createAnonClient thay thế.
 * Giữ lại để backward compat — hiện tại alias của createServiceClient.
 */
export const createClient = createServiceClient;
