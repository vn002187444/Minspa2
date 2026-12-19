import { NextResponse } from 'next/server';
import { runMarketingCampaign } from '@/lib/cron/marketing';
import { verifyBearerAuth } from '@/lib/autoseo-partner';

export async function GET(request: Request) {
  try {
    // Fail-closed constant-time Bearer token verification
    if (!verifyBearerAuth(request.headers.get('authorization'), process.env.CRON_SECRET || '')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const result = await runMarketingCampaign();
    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 });
  }
}
