import { NextResponse } from 'next/server';
import { batchAutoAssign } from '@/lib/scheduling';
import { verifyBearerAuth } from '@/lib/autoseo-partner';

export async function GET(req: Request) {
  if (!verifyBearerAuth(req.headers.get('authorization'), process.env.CRON_SECRET || '')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const assignedCount = await batchAutoAssign();
    return NextResponse.json({ success: true, assignedCount });
  } catch (error: unknown) {
    console.error('[CRON] Auto-assign error:', error);
    return NextResponse.json({ success: false, error: 'Internal error' }, { status: 500 });
  }
}
