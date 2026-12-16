import { MetadataRoute } from 'next';
import { createClient } from '@/utils/supabase/server';
import { getBaseUrl } from '@/lib/env';
import { logger } from '@/lib/logger';
import { slugify } from '@/lib/slugify';
import { LANGUAGES, DEFAULT_LOCALE } from '@/lib/i18n/config';
import { isBeautyNichePost, isBrokenViSlug } from '@/lib/blog-niche';

export const dynamic = 'force-dynamic';

// Helper để sinh hreflang alternates cho sitemap (đáp ứng yêu cầu B full 9 locales)
// Next MetadataRoute.Sitemap hỗ trợ `alternates: { languages: {...} }` -> render <xhtml:link>
function withHreflang(url: string): MetadataRoute.Sitemap[number]['alternates'] {
  const { origin, pathname } = new URL(url);
  const path = pathname === '/' ? '' : pathname;
  const langs: Record<string, string> = {};
  for (const loc of Object.keys(LANGUAGES)) {
    langs[loc] = `${origin}/${loc}${path}`;
  }
  langs['x-default'] = `${origin}/${DEFAULT_LOCALE}${path}`;
  return { languages: langs };
}

async function fetchAllPublishedBlogs(supabase: Awaited<ReturnType<typeof createClient>>) {
  const rows: any[] = [];
  const batchSize = 1000;
  for (let offset = 0; offset < 5000; offset += batchSize) {
    const { data, error } = await supabase
      .from('blogs')
      .select('slug, title, summary, keywords, image_alt, created_at, updated_at')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .range(offset, offset + batchSize - 1);

    if (error) {
      logger.error('Error fetching blogs for sitemap', error as unknown as Error);
      break;
    }
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < batchSize) break;
  }
  return rows;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getBaseUrl().replace(/\/+$/, '');

  const routes: MetadataRoute.Sitemap = [
    '',
    '/about',
    '/faq',
    '/booking',
    '/blog',
    '/game',
    '/solver-ios',
    '/solver-ultimate',
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date().toISOString(),
    changeFrequency: 'daily' as const,
    priority: route === '' ? 1.0 : route === '/about' || route === '/faq' ? 0.7 : 0.8,
    alternates: withHreflang(`${baseUrl}${route}`),
  }));

  const blogMap = new Map<string, MetadataRoute.Sitemap[number]>();
  const svcMap = new Map<string, MetadataRoute.Sitemap[number]>();

  try {
    const supabase = await createClient();
    const [blogsData, servicesRes] = await Promise.all([
      fetchAllPublishedBlogs(supabase),
      supabase
        .from('services')
        .select('name, updated_at, created_at, is_active')
        .eq('is_active', true)
        .limit(200),
    ]);

    for (const post of blogsData) {
      if (!isBeautyNichePost(post)) continue;
      const slug = String(post.slug || '').trim();
      if (!slug || /\s/.test(slug)) continue;
      if (isBrokenViSlug(slug)) continue;
      const url = `${baseUrl}/blog/${slug}`;
      try {
        new URL(url);
      } catch {
        continue;
      }
      blogMap.set(slug, {
        url,
        lastModified: (post.updated_at || post.created_at)
          ? new Date(post.updated_at || post.created_at).toISOString()
          : new Date().toISOString(),
        changeFrequency: 'weekly',
        priority: 0.7,
      });
    }

    if (servicesRes.error) {
      logger.error('Error fetching services for sitemap', servicesRes.error as unknown as Error);
    } else if (servicesRes.data) {
      for (const s of servicesRes.data as any[]) {
        const slug = slugify(s.name || '');
        if (!slug) continue;
        const url = `${baseUrl}/dich-vu/${slug}`;
        try {
          new URL(url);
        } catch {
          continue;
        }
        svcMap.set(slug, {
          url,
          lastModified: s.updated_at || s.created_at ? new Date(s.updated_at || s.created_at).toISOString() : new Date().toISOString(),
          changeFrequency: 'weekly',
          priority: 0.8,
          alternates: withHreflang(url),
        });
      }
    }
  } catch (err) {
    logger.error('Error generating sitemap entries', err as Error);
  }

  return [...routes, ...blogMap.values(), ...svcMap.values()];
}
