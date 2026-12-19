import crypto from 'node:crypto';

export const AUTOSEO_PROTOCOL_VERSION = '1.0.0';

/**
 * Durable serverless replay-protection for AutoSEO webhook nonces using Supabase `rate_limits` table.
 * Returns true if nonce is fresh and recorded; false if replayed.
 */
export async function claimAutoSeoNonce(nonce: string): Promise<boolean> {
  if (!nonce || nonce.length > 128) return false;
  try {
    const { createServiceClient } = await import('@/utils/supabase/server');
    const supabase = await createServiceClient();
    const key = `autoseo_nonce:${nonce}`;
    const { error } = await supabase
      .from('rate_limits')
      .insert({ key, count: 1, reset_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() });
    if (error && (error.code === '23505' || String(error.message).includes('duplicate'))) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export function getAutoSeoSecret(): string {
  return (
    process.env.AUTOSEO_PARTNER_SECRET ||
    process.env.AUTOSEO_SHARED_SECRET ||
    ''
  ).trim();
}

export function getSiteBaseUrl(reqUrl?: string): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || process.env.SITE_URL || '').trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (reqUrl) {
    try {
      const u = new URL(reqUrl);
      return `${u.protocol}//${u.host}`;
    } catch {
      // ignore
    }
  }
  return 'https://spa.minds.io.vn';
}

export function verifyBearerAuth(authHeader: string | null, secret: string): boolean {
  if (!secret) return false;
  const expected = `Bearer ${secret}`;
  if (!authHeader) return false;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyAutoSeoSignature(params: {
  rawBody: string;
  timestamp: string | null;
  nonce: string | null;
  signatureHeader: string | null;
  secret: string;
}): { ok: boolean; reason?: string } {
  const { rawBody, timestamp, nonce, signatureHeader, secret } = params;
  if (!secret) return { ok: false, reason: 'missing_secret' };
  if (!timestamp || !nonce || !signatureHeader) return { ok: false, reason: 'missing_headers' };

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return { ok: false, reason: 'invalid_timestamp' };
  const driftMs = Math.abs(Date.now() - ts);
  if (driftMs > 5 * 60 * 1000) return { ok: false, reason: 'timestamp_drift' };

  const providedHex = signatureHeader.replace(/^v1=/i, '').trim();
  const payload = `${timestamp}.${nonce}.${rawBody}`;
  const computedHex = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  const a = Buffer.from(computedHex, 'utf8');
  const b = Buffer.from(providedHex, 'utf8');
  if (a.length !== b.length) return { ok: false, reason: 'signature_length' };
  if (!crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'signature_mismatch' };
  return { ok: true };
}

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);
}

export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function markdownToBasicHtml(markdown: string): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inUl = false;
  let inOl = false;
  let para: string[] = [];

  const flushPara = () => {
    if (para.length) {
      const text = para.join(' ').trim();
      if (text) out.push(`<p>${inline(text)}</p>`);
      para = [];
    }
  };
  const closeLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  const inline = (text: string) => {
    let t = esc(text);
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
      const safeHref = String(href).replace(/"/g, '&quot;');
      return `<a href="${safeHref}">${label}</a>`;
    });
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    return t;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      closeLists();
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (h) {
      flushPara();
      closeLists();
      const level = Math.min(6, h[1].length);
      out.push(`<h${level}>${inline(h[2].trim())}</h${level}>`);
      continue;
    }
    const ul = /^[-*]\s+(.*)$/.exec(trimmed);
    if (ul) {
      flushPara();
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul>');
        inUl = true;
      }
      out.push(`<li>${inline(ul[1].trim())}</li>`);
      continue;
    }
    const ol = /^\d+\.\s+(.*)$/.exec(trimmed);
    if (ol) {
      flushPara();
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol>');
        inOl = true;
      }
      out.push(`<li>${inline(ol[1].trim())}</li>`);
      continue;
    }
    para.push(trimmed);
  }
  flushPara();
  closeLists();
  return out.join('\n').trim();
}

export function sanitizeBasicHtml(html: string): string {
  // Minimal server-safe sanitization: strip scripts/iframes/event handlers/javascript: URLs.
  let out = html;
  out = out.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  out = out.replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '');
  out = out.replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  out = out.replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
  return out;
}

const seenNonces = new Map<string, number>();

export function checkAndStoreNonce(nonce: string, ttlMs = 5 * 60 * 1000): boolean {
  const now = Date.now();
  // opportunistic cleanup
  if (seenNonces.size > 5000) {
    for (const [k, exp] of seenNonces) {
      if (exp <= now) seenNonces.delete(k);
    }
  }
  const exp = seenNonces.get(nonce);
  if (exp && exp > now) return false;
  seenNonces.set(nonce, now + ttlMs);
  return true;
}

export type AutoSeoPublishPayload = {
  title?: string;
  slug?: string;
  excerpt?: string;
  contentMarkdown?: string;
  contentHtml?: string;
  metaTitle?: string;
  metaDescription?: string;
  featuredImage?: { url?: string; alt?: string };
  featuredImageUrl?: string;
  categories?: Array<string | { slug?: string; name?: string }>;
  tags?: string[];
  seo?: { metaTitle?: string; metaDescription?: string; schemaJsonLd?: string };
  schemaJsonLd?: string;
  sourceAttribution?: { sourceName?: string; sourceUrl?: string };
};
