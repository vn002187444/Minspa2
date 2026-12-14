'use server'

import { cache } from "react";
import { createClient } from "@/utils/supabase/server";
import { getSession } from "@/utils/auth";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { sanitizeHtml, stripHtml } from "@/lib/sanitize";
import { cleanBlogTitle, normalizeNFC } from "@/lib/utils";
import { ensureGeoAlt, generateBlogImageAlt } from "@/lib/image-alt";
import { isBeautyNichePost, matchesBlogCategory } from "@/lib/blog-niche";

function sanitizePost(post: any) {
  const normalized = normalizeNFC(post || {});
  const sanitized: Record<string, any> = {
    ...normalized,
    title: cleanBlogTitle(normalized.title || ''),
    summary: stripHtml(normalized.summary || ''),
  };
  if (normalized.content !== undefined) {
    sanitized.content = sanitizeHtml(normalized.content || '');
  }
  return sanitized;
}

async function fetchAllPublicBlogRows() {
  const supabase = await createClient();
  const rows: any[] = [];
  const batchSize = 1000;
  let includeCategoryCol = true;

  for (let offset = 0; offset < 5000; offset += batchSize) {
    let data: any[] | null = null;
    let error: any = null;

    if (includeCategoryCol) {
      const res = await supabase
        .from('blogs')
        .select('id, title, slug, summary, image_url, image_alt, created_at, updated_at, published, keywords, category')
        .eq('published', true)
        .order('created_at', { ascending: false })
        .range(offset, offset + batchSize - 1);
      data = res.data;
      error = res.error;
    } else {
      const res = await supabase
        .from('blogs')
        .select('id, title, slug, summary, image_url, image_alt, created_at, updated_at, published, keywords')
        .eq('published', true)
        .order('created_at', { ascending: false })
        .range(offset, offset + batchSize - 1);
      data = res.data;
      error = res.error;
    }

    if (error && includeCategoryCol && /column.*category/i.test(error.message || '')) {
      includeCategoryCol = false;
      const retry = await supabase
        .from('blogs')
        .select('id, title, slug, summary, image_url, image_alt, created_at, updated_at, published, keywords')
        .eq('published', true)
        .order('created_at', { ascending: false })
        .range(offset, offset + batchSize - 1);
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error("Error reading public blogs:", error);
      break;
    }
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < batchSize) break;
  }

  return rows;
}

const getCachedAllPublicBlogPosts = unstable_cache(
  async () => {
    const rows = await fetchAllPublicBlogRows();
    return rows.filter(isBeautyNichePost).map(sanitizePost);
  },
  ['blog-posts-all-public'],
  { revalidate: 300, tags: ['blog-posts'] }
);

export async function getBlogPosts(
  page: number = 1,
  pageSize: number = 6,
  includeDrafts: boolean = false,
  category?: string
) {
  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.max(1, Math.min(100, Number(pageSize) || 6));

  if (!includeDrafts) {
    const allPublic = await getCachedAllPublicBlogPosts();
    const filtered = category
      ? allPublic.filter((post: any) => matchesBlogCategory(post, category))
      : allPublic;
    const total = filtered.length;
    const from = (safePage - 1) * safePageSize;
    return {
      posts: filtered.slice(from, from + safePageSize),
      total,
      page: safePage,
      pageSize: safePageSize,
      totalPages: Math.ceil(total / safePageSize),
    };
  }

  const session = await getSession();
  if (!session || (session.user.role !== 'ADMIN' && session.user.role !== 'MANAGER')) {
    return getBlogPosts(safePage, safePageSize, false, category);
  }

  const supabase = await createClient();
  const from = (safePage - 1) * safePageSize;
  const to = from + safePageSize - 1;

  const { data: posts, count, error } = await supabase
    .from('blogs')
    .select('id, title, slug, summary, content, image_url, image_alt, created_at, updated_at, published, keywords', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    console.error("Error reading admin blogs:", error);
    return { posts: [], total: 0, page: safePage, pageSize: safePageSize, totalPages: 0 };
  }

  const total = count ?? posts?.length ?? 0;
  return {
    posts: (posts || []).map(sanitizePost),
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages: Math.ceil(total / safePageSize),
  };
}

const getMemoizedBlogPostBySlug = cache(async (slug: string) => {
  return unstable_cache(
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from('blogs')
        .select('id, title, slug, summary, content, image_url, image_alt, created_at, updated_at, keywords')
        .eq('slug', slug)
        .eq('published', true)
        .single();

      if (error || !data) {
        if (error) {
          console.warn(`Blog not found for slug: ${slug}, error:`, error?.message);
        }
        return null;
      }
      if (!isBeautyNichePost(data)) {
        return null;
      }
      return sanitizePost(data);
    },
    ['blog-post-by-slug', slug],
    { revalidate: 300, tags: ['blog-posts', `blog-post-${slug}`] }
  )();
});

export async function getBlogPostBySlug(slug: string) {
  if (!slug) return null;
  return getMemoizedBlogPostBySlug(slug);
}

export async function saveBlogPost(postData: {
  id?: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  image_url: string;
  image_alt?: string;
  published?: boolean;
  keywords?: string;
}) {
  const session = await getSession();
  if (!session || (session.user.role !== 'ADMIN' && session.user.role !== 'MANAGER')) {
    throw new Error('Unauthorized: Bạn không có quyền thực hiện thao tác này.');
  }

  const supabase = await createClient();
  const now = new Date().toISOString();
  const normalized = normalizeNFC(postData) as typeof postData;

  // Validation heading: content phải có ít nhất 1 H2 (## ) — đồng bộ Auto SEO/kho (H1 là title)
  const rawContent = String(normalized.content || '');
  const isHtml = /<[a-z][\s\S]*>/i.test(rawContent);
  const h2Count = isHtml
    ? (rawContent.match(/<h2\b/gi) || []).length
    : (rawContent.match(/^##\s+/gm) || []).length;
  if (h2Count < 1) {
    throw new Error('Nội dung thiếu H2 (## Tiêu đề). Vui lòng thêm ít nhất 1-3 H2 thuần text, mỗi H2/H3 cách nhau 1 dòng trống. H1 là tiêu đề bài viết, không dùng # trong nội dung.');
  }
  // Cấm H1 trong content (dù là markdown # hay <h1>)
  if (!isHtml && /^#\s+/m.test(rawContent) && !/^##\s+/m.test(rawContent)) {
    throw new Error('Cấm dùng "# " (H1) trong nội dung — H1 đã là tiêu đề. Chỉ dùng ## H2 và ### H3 thuần text.');
  }
  if (isHtml && /<h1\b/i.test(rawContent)) {
    throw new Error('Cấm dùng <h1> trong nội dung — H1 đã là tiêu đề. Chỉ dùng <h2>/<h3>.');
  }

  const cleanedTitle = cleanBlogTitle(normalized.title || '') || normalized.title;

  // Enforce GEO alt: not null, NFC, contains Lavita/Thủ Đức
  const enforcedAlt = normalized.image_alt?.trim()
    ? ensureGeoAlt(normalized.image_alt, cleanedTitle).normalize('NFC')
    : ensureGeoAlt(generateBlogImageAlt(cleanedTitle), cleanedTitle).normalize('NFC');

  if (postData.id) {
    const updates: Record<string, unknown> = {
      title: cleanedTitle,
      slug: normalized.slug,
      summary: stripHtml(normalized.summary || ''),
      content: sanitizeHtml(normalized.content || ''),
      image_url: normalized.image_url,
      image_alt: enforcedAlt,
      keywords: normalized.keywords || '',
      updated_at: now,
    };

    // Handle publish status
    if (normalized.published !== undefined) {
      updates.published = normalized.published;
      if (normalized.published) {
        // Set published_at only if not already set
        const { data: existing } = await supabase
          .from('blogs')
          .select('published_at')
          .eq('id', normalized.id)
          .maybeSingle();

        if (existing && !existing.published_at) {
          updates.published_at = now;
        }
      }
    }

    const { error } = await supabase
      .from('blogs')
      .update(updates)
      .eq('id', normalized.id);

    if (error) {
      throw new Error(error.message || 'Lỗi khi cập nhật bài viết.');
    }
  } else {
    // Check if slug is taken
    const { data: existing } = await supabase
      .from('blogs')
      .select('id')
      .eq('slug', normalized.slug)
      .maybeSingle();

    if (existing) {
      throw new Error('Slug này đã tồn tại, vui lòng đổi tiêu đề bài viết khác hoặc chỉnh sửa link tay.');
    }

    const isPublished = normalized.published !== false;

    const { error } = await supabase
      .from('blogs')
      .insert({
        title: normalized.title,
        slug: normalized.slug,
        summary: stripHtml(normalized.summary || ''),
        content: sanitizeHtml(normalized.content || ''),
        image_url: normalized.image_url || 'https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=800&auto=format&fit=crop',
        image_alt: enforcedAlt,
        keywords: normalized.keywords || '',
        published: isPublished,
        published_at: isPublished ? now : null,
        created_at: now,
      });

    if (error) {
      throw new Error(error.message || 'Lỗi khi tạo mới bài viết.');
    }
  }

  revalidateTag('blog-posts', 'max');
  revalidateTag(`blog-post-${normalized.slug}`, 'max');
  revalidatePath('/');
  revalidatePath('/blog');
  revalidatePath(`/blog/${normalized.slug}`);
  revalidatePath('/sitemap.xml');
  revalidatePath('/admin/blog');
  return { success: true };
}

export async function deleteBlogPost(id: string) {
  const session = await getSession();
  // Only ADMIN is allowed to delete posts (MANAGER cannot delete)
  if (!session || session.user.role !== 'ADMIN') {
    throw new Error('Unauthorized: Chỉ tài khoản ADMIN mới có quyền xóa bài viết.');
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('blogs')
    .delete()
    .eq('id', id);

  if (error) {
    throw new Error(error.message || 'Lỗi khi xóa bài viết.');
  }

  revalidateTag('blog-posts', 'max');
  revalidatePath('/');
  revalidatePath('/blog');
  revalidatePath('/sitemap.xml');
  revalidatePath('/admin/blog');
  return { success: true };
}

export async function getCurrentSessionUser() {
  const session = await getSession();
  return session ? session.user : null;
}
