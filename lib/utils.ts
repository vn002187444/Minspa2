import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Recursively normalizes all strings in an object/array to NFC form.
 * Fixes "decomposed" Vietnamese characters (e.g., 'viê´t' -> 'viết').
 */
export function normalizeNFC<T>(data: T): T {
  if (typeof data === 'string') {
    return data.normalize('NFC') as unknown as T
  }
  if (Array.isArray(data)) {
    return data.map(normalizeNFC) as unknown as T
  }
  if (data !== null && typeof data === 'object') {
    const normalized: Record<string, any> = {}
    for (const key in data) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        normalized[key] = normalizeNFC((data as any)[key])
      }
    }
    return normalized as T
  }
  return data
}

/**
 * Strips accidental trailing brand suffixes (e.g. "| Spa Min", "| Min Nail & Hair", dangling "|")
 * from blog titles before rendering or storing.
 */
export function cleanBlogTitle(title: string): string {
  if (!title) return ''
  return title
    .normalize('NFC')
    .replace(/\s*\|\s*(?:Spa Min|Min Nail(?:\s*(?:&amp;|&)?\s*(?:Hair|Hai|Ha|H)?)?|Min Salon)\s*$/i, '')
    .replace(/\s*-\s*Min Nail(?:\s*(?:&amp;|&)?\s*(?:Hair|Hai|Ha|H)?)?\s*$/i, '')
    .replace(/\s*\|\s*$/, '')
    .trim()
}

/**
 * Formats an SEO <title> within maxLen (default 60 chars) on a clean word boundary,
 * only appending the brand suffix when it fits within budget.
 */
export function formatSeoTitle(
  rawTitle: string,
  brandSuffix = 'Min Nail & Hair',
  maxLen = 60,
): string {
  const cleaned = cleanBlogTitle(rawTitle)
  if (!cleaned) return brandSuffix
  const withBrand = `${cleaned} - ${brandSuffix}`
  if (withBrand.length <= maxLen) return withBrand
  if (cleaned.length <= maxLen) return cleaned

  const sliced = cleaned.slice(0, maxLen)
  const lastSpace = sliced.lastIndexOf(' ')
  const base = (lastSpace >= Math.floor(maxLen * 0.5) ? sliced.slice(0, lastSpace) : sliced)
    .replace(/[,:;|\-–—\s]+$/, '')
    .trim()
  return base || sliced.trim()
}
