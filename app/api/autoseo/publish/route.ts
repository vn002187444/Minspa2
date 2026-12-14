import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import {
  AutoSeoPublishPayload,
  checkAndStoreNonce,
  getAutoSeoSecret,
  getSiteBaseUrl,
  markdownToBasicHtml,
  sanitizeBasicHtml,
  slugify,
  stripHtml,
  verifyAutoSeoSignature,
} from '@/lib/autoseo-partner';
import { ensureGeoAlt, generateBlogImageAlt } from '@/lib/image-alt';
import { sanitizeHtml } from '@/lib/sanitize';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function pickCategory(payload: AutoSeoPublishPayload): string | null {
  const first = payload.categories?.[0];
  if (!first) return null;
  if (typeof first === 'string') return first;
  return first.slug || first.name || null;
}

export async function POST(req: NextRequest) {
  const secret = getAutoSeoSecret();
  if (!secret) {
    return NextResponse.json({ success: false, error: 'AUTOSEO_PARTNER_SECRET is not configured' }, { status: 503 });
  }

  const rawBody = await req.text();
  if (rawBody.length > 2 * 1024 * 1024) {
    return NextResponse.json({ success: false, error: 'Payload too large' }, { status: 413 });
  }

  const sig = verifyAutoSeoSignature({
    rawBody,
    timestamp: req.headers.get('x-autoseo-timestamp'),
    nonce: req.headers.get('x-autoseo-nonce'),
    signatureHeader: req.headers.get('x-autoseo-signature-256'),
    secret,
  });

  if (!sig.ok) {
    return NextResponse.json({ success: false, error: `Invalid signature: ${sig.reason}` }, { status: 401 });
  }

  const nonce = String(req.headers.get('x-autoseo-nonce') || '');
  if (!checkAndStoreNonce(nonce)) {
    return NextResponse.json({ success: false, error: 'Replay detected' }, { status: 409 });
  }

  let payload: AutoSeoPublishPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const title = String(payload.title || '').trim();
  const slug = String(payload.slug || slugify(title)).trim();
  if (!title || !slug) {
    return NextResponse.json({ success: false, error: 'Missing title/slug' }, { status: 400 });
  }

  const offNicheCheckText = [
    title,
    String(payload.excerpt || ''),
    String(payload.seo?.metaDescription || payload.metaDescription || ''),
    pickCategory(payload) || '',
    Array.isArray(payload.tags) ? payload.tags.join(' ') : '',
    stripHtml(String(payload.contentHtml || payload.contentMarkdown || '')).slice(0, 1500),
  ]
    .join(' ')
    .toLowerCase();

  const OFF_NICHE_BLOCK_REGEX =
    /\b(bitcoin|crypto|cryptocurrency|ethereum|blockchain|web3|nft|forex|white elephant|prank box|tiktok settlement|donald trump|presidential election|cve-\d{4}|malware|ransomware)\b/i;
  const BEAUTY_SPA_POSITIVE_REGEX =
    /(spa|nail|móng|tóc|gội|dưỡng sinh|massage|chăm sóc da|da mặt|mụn|nám|tàn nhang|trẻ hóa|làm đẹp|nối mi|phun xăm|triệt lông|thư giãn|cổ vai gáy|facial|skincare|beauty|wellness|hair|manicure|pedicure|collagen|serum|mỹ phẩm|lavita|min spa|min nail)/i;

  if (OFF_NICHE_BLOCK_REGEX.test(offNicheCheckText) || !BEAUTY_SPA_POSITIVE_REGEX.test(offNicheCheckText)) {
    return NextResponse.json(
      { success: false, error: 'Off-niche content rejected for Min Spa / Min Nail' },
      { status: 422 },
    );
  }

  const excerpt = String(payload.excerpt || '').trim().slice(0, 500);
  const metaTitle = String(payload.seo?.metaTitle || payload.metaTitle || title).trim().slice(0, 120);
  const metaDescription = String(payload.seo?.metaDescription || payload.metaDescription || excerpt || title)
    .trim()
    .slice(0, 300);
  const featuredImageUrl = String(payload.featuredImage?.url || payload.featuredImageUrl || '').trim();
  const featuredImageAlt = String(payload.featuredImage?.alt || '').trim();
  const category = pickCategory(payload);

  const contentHtmlRaw = String(payload.contentHtml || '').trim();
  const contentMarkdown = String(payload.contentMarkdown || '').trim();
  const renderedHtml = contentHtmlRaw || (contentMarkdown ? markdownToBasicHtml(contentMarkdown) : '');
  const safeHtml = sanitizeHtml(sanitizeBasicHtml(renderedHtml));
  if (!safeHtml) {
    return NextResponse.json({ success: false, error: 'Missing contentHtml/contentMarkdown' }, { status: 400 });
  }

  const keywords = Array.isArray(payload.tags) ? payload.tags.filter(Boolean).join(', ') : '';
  const imageAlt = ensureGeoAlt(featuredImageAlt || generateBlogImageAlt(title), title).normalize('NFC');
  const now = new Date().toISOString();
  const baseUrl = getSiteBaseUrl(req.url);

  try {
    const supabase = await createClient();

    // Try rich schema first, fall back to minimal blog schema.
    const richRow: Record<string, any> = {
      title,
      slug,
      summary: excerpt || stripHtml(safeHtml).slice(0, 220),
      content: safeHtml,
      image_url: featuredImageUrl || 'https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=1200&auto=format&fit=crop',
      image_alt: imageAlt,
      keywords,
      published: true,
      published_at: now,
      updated_at: now,
      meta_title: metaTitle,
      meta_description: metaDescription,
      source_name: payload.sourceAttribution?.sourceName || 'AutoSEO Hub',
      source_url: payload.sourceAttribution?.sourceUrl || null,
      autoseo_article_id: null,
      schema_jsonld: payload.seo?.schemaJsonLd || payload.schemaJsonLd || null,
      category: category,
    };

    const minimalRow: Record<string, any> = {
      title,
      slug,
      summary: excerpt || stripHtml(safeHtml).slice(0, 220),
      content: safeHtml,
      image_url: featuredImageUrl || 'https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=1200&auto=format&fit=crop',
      image_alt: imageAlt,
      keywords,
      published: true,
      published_at: now,
      updated_at: now,
    };

    let saved: any = null;
    let saveError: any = null;

    // Upsert by slug. Some deployments may not have all rich columns; retry with minimal.
    for (const row of [richRow, minimalRow]) {
      const attempt = await supabase
        .from('blogs')
        .upsert(row, { onConflict: 'slug' })
        .select('id, slug, title')
        .single();
      if (!attempt.error) {
        saved = attempt.data;
        saveError = null;
        break;
      }
      saveError = attempt.error;
      // If error looks unrelated to unknown columns, stop retrying.
      const msg = String(attempt.error.message || '').toLowerCase();
      const columnIssue = msg.includes('column') && (msg.includes('does not exist') || msg.includes('schema cache'));
      if (!columnIssue) break;
    }

    if (saveError || !saved) {
      return NextResponse.json({ success: false, error: saveError?.message || 'Save failed' }, { status: 500 });
    }

    const savedSlug = String(saved.slug || slug);
    try {
      revalidateTag('blog-posts', 'max');
      revalidateTag(`blog-post-${savedSlug}`, 'max');
      revalidatePath('/blog');
      revalidatePath(`/blog/${savedSlug}`);
      revalidatePath('/sitemap.xml');
    } catch {
      // Cache invalidation is best-effort outside standard request runtime
    }

    const publishedUrl = `${baseUrl}/blog/${savedSlug}`;
    return NextResponse.json({
      success: true,
      articleId: String(saved.id),
      slug: savedSlug,
      publishedUrl,
      status: 'published',
    }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Internal error' }, { status: 500 });
  }
}
