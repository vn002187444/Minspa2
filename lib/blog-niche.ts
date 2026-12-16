import { slugify } from '@/lib/autoseo-partner';

export const OFF_NICHE_BLOCK_REGEX =
  /\b(bitcoin|crypto|cryptocurrency|ethereum|blockchain|web3|nft|forex|white elephant|prank box|tiktok settlement|donald trump|presidential election|cve-\d{4}|malware|ransomware)\b|(min\s*dance\s*studio|minstudio\.vn|chàng trai nhảy|nhảy giữa không trung|\b(zumba|jazz\s*funk|hip\s*hop|hiphop|couple\s*dance|dance\s*fitness|strip\s*dance|cover\s*dance|dance\s*kids|múa\s*đương\s*đại|múa\s*cổ\s*trang|khiêu\s*vũ|học\s*nhảy|lớp\s*nhảy|nhảy\s*hiện\s*đại|nhảy\s*giảm\s*cân|biên\s*đạo|phòng\s*tập\s*nhảy|điệu\s*nhảy)\b)/i;

export const BEAUTY_SPA_POSITIVE_REGEX =
  /(spa|nail|móng|tóc|gội|dưỡng sinh|massage|chăm sóc da|da mặt|mụn|nám|tàn nhang|trẻ hóa|làm đẹp|nối mi|phun xăm|triệt lông|thư giãn|cổ vai gáy|facial|skincare|beauty|wellness|hair|manicure|pedicure|collagen|serum|mỹ phẩm|chà gót|cắt da|sơn gel|ombre|peel|laser|thảo dược|chăm sóc|thẩm mỹ|salon|bảng giá|liệu trình|min\s*spa|min\s*nail)/i;

export const BROKEN_VI_SLUG_REGEX =
  /(^|-)(goi-au|thu-uc|ia-chi|ang-cap|lam-ep|on-au|ben-ep|inh-a|oc-la|ia-iem)(-|$)/;

export function isBrokenViSlug(slug: string | null | undefined): boolean {
  if (!slug) return false;
  return BROKEN_VI_SLUG_REGEX.test(slug.trim().toLowerCase());
}

export interface BlogNicheInput {
  title?: string | null;
  slug?: string | null;
  summary?: string | null;
  keywords?: string | null;
  image_alt?: string | null;
  category?: unknown;
  content?: string | null;
}

export interface BlogCategoryDef {
  slug: string;
  name: string;
  aliases: string[];
  pattern: RegExp;
}

export const BLOG_CATEGORIES: BlogCategoryDef[] = [
  {
    slug: 'duong-sinh',
    name: 'Gội Đầu Dưỡng Sinh',
    aliases: ['duong-sinh', 'goi-dau', 'goi-dau-duong-sinh', 'goi-duong-sinh', 'goi-thao-duoc', 'bam-huyet'],
    pattern: /(dưỡng\s*sinh|gội\s*đầu|gội\s*thảo\s*dược|cổ\s*vai\s*gáy|bấm\s*huyệt|đả\s*thông\s*kinh\s*lạc)/i,
  },
  {
    slug: 'cham-soc-mong',
    name: 'Chăm Sóc Móng',
    aliases: ['cham-soc-mong', 'nail', 'nails', 'lam-mong', 'son-gel', 'mong', 'manicure', 'pedicure', 'cha-got'],
    pattern: /(nail|móng|sơn\s*gel|mắt\s*mèo|cắt\s*da|chà\s*gót|ombre|manicure|pedicure|nối\s*móng)/i,
  },
  {
    slug: 'cham-soc-da',
    name: 'Chăm Sóc Da',
    aliases: ['cham-soc-da', 'skincare', 'facial', 'phuc-hoi-da'],
    pattern: /(chăm\s*sóc\s*da|da\s*mặt|hàng\s*rào\s*bảo\s*vệ\s*da|peel|laser|dưỡng\s*ẩm|serum|facial|skincare|nám|tàn\s*nhang)/i,
  },
  {
    slug: 'tre-hoa',
    name: 'Trẻ Hóa',
    aliases: ['tre-hoa', 'anti-aging', 'nang-co'],
    pattern: /(trẻ\s*hóa|lão\s*hóa|nâng\s*cơ|căng\s*bóng|collagen)/i,
  },
  {
    slug: 'tri-mun',
    name: 'Trị Mụn',
    aliases: ['tri-mun', 'acne', 'mun'],
    pattern: /(trị\s*mụn|mụn\s*ẩn|mụn\s*viêm|nặn\s*mụn|lấy\s*nhân\s*mụn|\bmụn\b)/i,
  },
  {
    slug: 'cham-soc-toc',
    name: 'Chăm Sóc Tóc',
    aliases: ['cham-soc-toc', 'hair', 'toc', 'phuc-hoi-toc'],
    pattern: /(chăm\s*sóc\s*tóc|\buốn\b|\bnhuộm\b|\bduỗi\b|phục\s*hồi\s*tóc|rụng\s*tóc|da\s*đầu|tóc\s*hư\s*tổn)/i,
  },
  {
    slug: 'spa-body',
    name: 'Spa Body & Massage',
    aliases: ['spa-body', 'massage', 'massage-body', 'thu-gian'],
    pattern: /(massage|spa\s*body|đá\s*nóng|thư\s*giãn\s*body|xông\s*hơi|tẩy\s*tế\s*bào)/i,
  },
];

export function extractCategorySlug(raw: unknown): string | null {
  if (raw == null) return null;

  if (Array.isArray(raw)) {
    for (const item of raw) {
      const found = extractCategorySlug(item);
      if (found) return found;
    }
    return null;
  }

  if (typeof raw === 'object') {
    const obj = raw as { slug?: unknown; name?: unknown; id?: unknown };
    const candidate = obj.slug ?? obj.name ?? obj.id;
    return typeof candidate === 'string' && candidate.trim() ? slugify(candidate.trim()) : null;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return extractCategorySlug(JSON.parse(trimmed));
      } catch {
        // Fall through to plain string slugify
      }
    }
    return slugify(trimmed) || null;
  }

  return null;
}

export function resolveBlogCategory(raw: unknown): BlogCategoryDef | null {
  const normalized = extractCategorySlug(raw);
  if (!normalized) return null;

  for (const cat of BLOG_CATEGORIES) {
    if (cat.slug === normalized || cat.aliases.includes(normalized)) {
      return cat;
    }
  }
  return null;
}

export function isBeautyNichePost(post: BlogNicheInput): boolean {
  const categoryText = extractCategorySlug(post.category) || '';
  const combined = [
    post.title || '',
    post.slug || '',
    post.summary || '',
    post.keywords || '',
    post.image_alt || '',
    categoryText,
    post.content ? post.content.slice(0, 1500) : '',
  ]
    .join(' ')
    .normalize('NFC')
    .toLowerCase();

  if (!combined.trim()) return false;
  if (OFF_NICHE_BLOCK_REGEX.test(combined)) return false;
  return BEAUTY_SPA_POSITIVE_REGEX.test(combined);
}

export function stripBrandMentions(text: string): string {
  return text
    .replace(/\bmin\s*nail\s*(?:&amp;|&)\s*(?:hair|hai|ha|h)?\b/gi, ' ')
    .replace(/\bmin\s*nail\s+hair\b/gi, ' ')
    .replace(/\bmin\s*(?:nail|spa|salon)\b/gi, ' ')
    .replace(/\bmin-nail-hair\b/gi, ' ');
}

export function matchesBlogCategory(post: BlogNicheInput, requestedCategory: unknown): boolean {
  const reqSlug = extractCategorySlug(requestedCategory);
  if (!reqSlug || reqSlug === 'all' || reqSlug === 'tat-ca') return true;

  const targetCat = resolveBlogCategory(reqSlug);
  const postExplicitSlug = extractCategorySlug(post.category);
  const postExplicitCat = postExplicitSlug ? resolveBlogCategory(postExplicitSlug) : null;

  if (targetCat) {
    if (postExplicitCat && postExplicitCat.slug === targetCat.slug) {
      return true;
    }
    if (postExplicitSlug && (postExplicitSlug === targetCat.slug || targetCat.aliases.includes(postExplicitSlug))) {
      return true;
    }

    const keywordsSlugs = stripBrandMentions(post.keywords || '')
      .split(',')
      .map((k) => slugify(k.trim()))
      .filter(Boolean);
    if (keywordsSlugs.some((ks) => ks === targetCat.slug || targetCat.aliases.includes(ks))) {
      return true;
    }

    const titleAndSlug = stripBrandMentions([post.title || '', post.slug || ''].join(' ').normalize('NFC'));
    if (targetCat.pattern.test(titleAndSlug)) {
      return true;
    }

    // If title+slug clearly belongs to another category, don't let summary mentions misclassify it
    const titlePrimaryCat = BLOG_CATEGORIES.find((c) => c.pattern.test(titleAndSlug));
    if (titlePrimaryCat && titlePrimaryCat.slug !== targetCat.slug) {
      return false;
    }

    const restText = stripBrandMentions([post.summary || '', post.keywords || ''].join(' ').normalize('NFC'));
    return targetCat.pattern.test(restText);
  }

  // Fallback for any custom category slug not in BLOG_CATEGORIES
  if (postExplicitSlug && postExplicitSlug === reqSlug) return true;
  const textSlug = slugify(
    stripBrandMentions([post.title || '', post.slug || '', post.keywords || '', post.summary || ''].join(' '))
  );
  return textSlug.includes(reqSlug);
}

export function detectBlogCategory(post: BlogNicheInput): { slug: string; name: string } {
  const explicit = resolveBlogCategory(post.category);
  if (explicit) return { slug: explicit.slug, name: explicit.name };

  const titleAndSlug = stripBrandMentions([post.title || '', post.slug || ''].join(' ').normalize('NFC'));
  for (const cat of BLOG_CATEGORIES) {
    if (cat.pattern.test(titleAndSlug)) {
      return { slug: cat.slug, name: cat.name };
    }
  }

  const restText = stripBrandMentions([post.keywords || '', post.summary || ''].join(' ').normalize('NFC'));
  for (const cat of BLOG_CATEGORIES) {
    if (cat.pattern.test(restText)) {
      return { slug: cat.slug, name: cat.name };
    }
  }
  return { slug: 'lam-dep', name: 'Làm Đẹp' };
}
