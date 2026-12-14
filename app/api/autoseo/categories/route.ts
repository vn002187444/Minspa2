import { NextRequest, NextResponse } from 'next/server';
import { getAutoSeoSecret, verifyBearerAuth } from '@/lib/autoseo-partner';
import { BLOG_CATEGORIES } from '@/lib/blog-niche';

export const dynamic = 'force-dynamic';

const DEFAULT_CATEGORIES = [
  ...BLOG_CATEGORIES.map((c) => ({ id: c.slug, slug: c.slug, name: c.name })),
  { id: 'goi-dau', slug: 'goi-dau', name: 'Gội Đầu Dưỡng Sinh' },
];

export async function GET(req: NextRequest) {
  const secret = getAutoSeoSecret();
  if (!verifyBearerAuth(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ categories: DEFAULT_CATEGORIES });
}
