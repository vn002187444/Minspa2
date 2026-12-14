import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { rateLimit } from '@/lib/rate-limit';
import { isBeautyNichePost } from '@/lib/blog-niche';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q')?.trim();

    if (!query) {
      return NextResponse.json({ success: true, results: { articles: [], services: [] } });
    }

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anonymous';
    const rl = await rateLimit(`search:${ip}`, 20, 60);
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: 'Quá nhiều yêu cầu. Thử lại sau.' }, { status: 429 });
    }

    const supabase = await createClient();

    // Normalize query for Vietnamese accent-insensitive search
    const normalizedQuery = query.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

    // Search in Blogs (Manual) + SEO Articles (Auto) — try FTS first, fallback to ilike with unaccent
    const { data: blogPosts, error: blogErr } = await supabase
      .from('blogs')
      .select('id, title, slug, summary, keywords, image_url, image_alt')
      .eq('published', true)
      .textSearch('search_vector', normalizedQuery || query, {
        config: 'simple',
        type: 'websearch',
      })
      .limit(10);

    const { data: seoArticles, error: seoErr } = await supabase
      .from('seo_articles')
      .select('id, topic, image_url')
      .textSearch('search_vector', normalizedQuery || query, {
        config: 'simple',
        type: 'websearch',
      })
      .limit(5);

    // Search in Services
    const { data: services, error: serviceErr } = await supabase
      .from('services')
      .select('id, name, price, duration')
      .eq('is_active', true)
      .textSearch('search_vector', normalizedQuery || query, {
        config: 'simple',
        type: 'websearch',
      })
      .limit(5);

    if (blogErr && seoErr && serviceErr) {
      throw new Error(`Search error: ${blogErr.message} | ${seoErr.message} | ${serviceErr.message}`);
    }

    // Combine blogs and seo articles into one list
    const allArticles = [
      ...(blogPosts || []).filter(isBeautyNichePost).slice(0, 5).map(p => ({ ...p, type: 'manual', link: `/blog/${p.slug}` })),
      ...(seoArticles || []).filter(p => isBeautyNichePost({ title: p.topic })).map(p => ({ ...p, type: 'auto', title: p.topic, link: `/blog/${p.id}` }))
    ]        .sort((_a, _b) => 0); // could add ranking here

    return NextResponse.json({
      success: true,
      results: {
        articles: allArticles,
        services: services || [],
      },
    });
  } catch (error: unknown) {
    console.error('[API SEARCH ERROR]:', error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
  }
}
