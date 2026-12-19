import { NextResponse, type NextRequest } from "next/server";
import { decrypt, encrypt } from "@/utils/auth";
import { DEFAULT_LOCALE, LANGUAGES } from "@/lib/i18n/config";

const LOCALES = Object.keys(LANGUAGES); // vi, en, ko, zh-CN, ja, th, fr, de, es
const CANONICAL_HOST = "spa.minds.io.vn";
const BLOCKED_SCRAPER_REGEX =
  /Reflectionbot|Bytespider|PetalBot|Amazonbot|SemrushBot|AhrefsBot|MJ12bot|DotBot|BLEXBot|DataForSeoBot|MegaIndex|SerpstatBot/i;

export async function proxy(request: NextRequest) {
  const userAgent = request.headers.get("user-agent") || "";
  if (BLOCKED_SCRAPER_REGEX.test(userAgent)) {
    return new NextResponse("Access Forbidden: Aggressive scraper bot blocked.", {
      status: 403,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  // Domain canonical: redirect alternate hosts -> spa.minds.io.vn (308)
  const host = request.headers.get("host") || "";
  const isAltHost = host.includes("min-nail-hair") || host.includes("minnailhair") || host === "minhair.vercel.app";
  if (host && host !== CANONICAL_HOST && isAltHost) {
    const url = new URL(request.url);
    url.host = CANONICAL_HOST;
    url.protocol = "https:";
    return NextResponse.redirect(url, 308);
  }
  const isPreviewHost = host.includes("vercel.app") && host !== CANONICAL_HOST;

  // i18n: detect /{locale}/ prefix -> set cookie + rewrite to non-prefixed path for routing
  const pathname = request.nextUrl.pathname;
  const firstSeg = pathname.split("/")[1];
  const hasLocalePrefix = LOCALES.includes(firstSeg);
  let localeFromPath: string | null = null;
  let strippedPath = pathname;
  let rewriteUrl: URL | null = null;
  if (hasLocalePrefix) {
    localeFromPath = firstSeg;
    // Strip locale prefix for internal routing (keep distinct URL in browser via rewrite)
    strippedPath = pathname.replace(`/${firstSeg}`, "") || "/";
    rewriteUrl = new URL(strippedPath + request.nextUrl.search, request.url);
  } else if (pathname === "/" || pathname === "") {
    // x-default -> canonical vi, redirect to /vi for hreflang clarity (keep root also accessible)
    // Do not force redirect for bots that request root, but set header
  }

  const requestHeaders = new Headers(request.headers);
  let response: NextResponse;
  if (rewriteUrl) {
    requestHeaders.set("x-locale", localeFromPath!);
    requestHeaders.set("x-locale-path", pathname);
    requestHeaders.set("x-has-locale-prefix", "1");
    response = NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } });
    // Persist locale to cookie for next requests / layout
    response.cookies.set("locale", localeFromPath!, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    response.headers.set("x-locale", localeFromPath!);
    response.headers.set("x-locale-path", pathname);
    response.headers.set("x-has-locale-prefix", "1");
    if (localeFromPath !== "vi" && strippedPath.startsWith("/blog")) {
      response.headers.set("X-Robots-Tag", "noindex, follow");
    }
  } else {
    // If no prefix, ensure locale cookie exists; layout will fallback to DEFAULT_LOCALE
    const cookieLocale = request.cookies.get("locale")?.value;
    const lang = cookieLocale && LANGUAGES[cookieLocale] ? cookieLocale : DEFAULT_LOCALE;
    requestHeaders.set("x-locale", lang);
    requestHeaders.delete("x-locale-path");
    requestHeaders.delete("x-has-locale-prefix");
    response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("x-locale", lang);
  }
  if (isPreviewHost) response.headers.set("X-Robots-Tag", "noindex, nofollow");

  const session = request.cookies.get("session")?.value;

  if (session) {
    const parsed = await decrypt(session);
    if (parsed) {
      const SESSION_TTL_SEC = 7 * 24 * 60 * 60;
      const expires = new Date(Date.now() + SESSION_TTL_SEC * 1000);
      const newSession = await encrypt({
        user: parsed.user,
        expires,
      });
      response.cookies.set("session", newSession, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_TTL_SEC,
      });
    }
  }

  const freshSession = response.cookies.get("session")?.value || session;

  // Normalize path for auth check (strip locale prefix)
  const authPath = hasLocalePrefix ? pathname.replace(`/${firstSeg}`, "") || "/" : pathname;
  if (authPath.startsWith("/admin") || authPath.startsWith("/staff")) {
    if (!freshSession) {
      return NextResponse.redirect(new URL("/login?auth_err=1", request.url));
    }
    const parsed = await decrypt(freshSession);
    if (!parsed) {
      const redirectRes = NextResponse.redirect(new URL("/login?auth_err=1", request.url));
      redirectRes.cookies.set("session", "", { maxAge: 0, path: "/" });
      return redirectRes;
    }
    const user = parsed.user;

    if (authPath.startsWith("/admin") && user.role?.toUpperCase() !== "ADMIN" && user.role?.toUpperCase() !== "MANAGER") {
      return NextResponse.redirect(new URL("/login?auth_err=1", request.url));
    }
    if (authPath.startsWith("/staff") && user.role?.toUpperCase() !== "STAFF" && user.role?.toUpperCase() !== "MANAGER") {
      return NextResponse.redirect(new URL("/login?auth_err=1", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap\\.xml|robots\\.txt|llms\\.txt|manifest\\.json|sw\\.js|api/cron|api/autoseo|api/health|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|css|js|woff2)$).*)",
  ],
};
