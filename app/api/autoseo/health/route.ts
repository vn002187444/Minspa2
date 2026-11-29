import { NextResponse } from 'next/server';
import { AUTOSEO_PROTOCOL_VERSION, getAutoSeoSecret } from '@/lib/autoseo-partner';

export const dynamic = 'force-dynamic';

export async function GET() {
  const hasSecret = !!getAutoSeoSecret();
  return NextResponse.json({
    status: 'ok',
    protocolVersion: AUTOSEO_PROTOCOL_VERSION,
    canPublish: hasSecret,
    site: 'spa.minds.io.vn',
    time: new Date().toISOString(),
  });
}
