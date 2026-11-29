import { NextRequest, NextResponse } from 'next/server';
import { getAutoSeoSecret, verifyBearerAuth } from '@/lib/autoseo-partner';

export const dynamic = 'force-dynamic';

const DEFAULT_CATEGORIES = [
  { id: 'cham-soc-da', slug: 'cham-soc-da', name: 'Chăm Sóc Da' },
  { id: 'tre-hoa', slug: 'tre-hoa', name: 'Trẻ Hóa' },
  { id: 'tri-mun', slug: 'tri-mun', name: 'Trị Mụn' },
  { id: 'spa-body', slug: 'spa-body', name: 'Spa Body' },
  { id: 'goi-dau', slug: 'goi-dau', name: 'Gội Đầu Dưỡng Sinh' },
];

export async function GET(req: NextRequest) {
  const secret = getAutoSeoSecret();
  if (!verifyBearerAuth(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ categories: DEFAULT_CATEGORIES });
}
