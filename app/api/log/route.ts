import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { rateLimit } from '@/lib/rate-limit';

const MAX_LOG_BYTES = 4096;
const logSchema = z.object({
  level: z.enum(['info', 'warn', 'error']).optional(),
  message: z.string().max(500).optional(),
  event: z.string().max(120).optional(),
  path: z.string().max(300).optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
    const rl = await rateLimit(`log:${ip}`, 20, 60);
    if (!rl.allowed) {
      return NextResponse.json({ ok: true });
    }
    const raw = await req.text();
    if (raw.length > MAX_LOG_BYTES) {
      return NextResponse.json({ ok: false, error: 'Payload too large' }, { status: 413 });
    }
    const parsed = logSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Invalid log payload' }, { status: 400 });
    }
    // Sampling 1/10 in production to avoid log flood
    if (process.env.NODE_ENV === 'production' && Math.random() > 0.1) {
      return NextResponse.json({ ok: true });
    }
    if (process.env.NODE_ENV === 'production') {
      console.info('[API_LOG]', JSON.stringify(parsed.data));
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
