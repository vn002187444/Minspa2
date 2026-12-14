import { createClient } from '@/utils/supabase/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from('appointments').select('id').limit(1);
    
    if (error) {
      return NextResponse.json({ status: 'unhealthy', error: error.message }, { status: 503 });
    }
    
    return NextResponse.json({ status: 'ok', timestamp: new Date().toISOString() });
  } catch (err: unknown) {
    return NextResponse.json({ status: 'error', error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 });
  }
}
