import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getAutoSeoSecret, getSiteBaseUrl, verifyBearerAuth } from '@/lib/autoseo-partner';
import { isBeautyNichePost } from '@/lib/blog-niche';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const secret = getAutoSeoSecret();
  if (!verifyBearerAuth(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const limit = Math.max(1, Math.min(500, Number(req.nextUrl.searchParams.get('limit') || '100')));
  const baseUrl = getSiteBaseUrl(req.url);

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('blogs')
      .select('id, slug, title, summary, keywords, image_alt, published, published_at, created_at')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const items = (data || [])
      .filter((r: any) => r?.slug && r?.title && isBeautyNichePost(r))
      .map((r: any) => ({
        id: String(r.id),
        slug: String(r.slug),
        title: String(r.title),
        canonicalUrl: `${baseUrl}/blog/${r.slug}`,
        publishedAt: r.published_at || r.created_at || null,
      }));

    return NextResponse.json({ items });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal error' }, { status: 500 });
  }
}
