// Reconstructed layout.tsx for Min Nail & Hair application
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";

import SkipLink from "@/components/SkipLink";
import ThemeProvider from "@/components/ThemeProvider";
import ThemeBanner from "@/components/ThemeBanner";
import ErrorBoundary from "@/components/ErrorBoundary";
import WebVitals from "@/components/WebVitals";

import PwaSupport from "@/components/PwaSupport";
import { DEFAULT_LOCALE, LANGUAGES } from "@/lib/i18n/config";

import { getBaseUrl } from "@/lib/env";
import { getSeoSettings } from "@/lib/seo";

import AnimeMascot from "@/components/AnimeMascot";

import { Toaster } from "sonner";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
 
import WebSiteSchema from "@/components/WebSiteSchema";

export const viewport: Viewport = {
  themeColor: "#fbbf24",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
};

export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = getBaseUrl().replace(/\/+$/, '');
  const { headers } = await import('next/headers');
  const hdrs = await headers();
  const locale = hdrs.get('x-locale') || DEFAULT_LOCALE;
  const hasLocalePrefix = hdrs.get('x-has-locale-prefix') === '1';
  const isEnglish = locale === 'en';
  const canonicalUrl = hasLocalePrefix ? `${baseUrl}/${locale}` : baseUrl;

  const languages: Record<string, string> = {};
  for (const loc of Object.keys(LANGUAGES)) {
    languages[loc] = `${baseUrl}/${loc}`;
  }
  languages['x-default'] = `${baseUrl}/vi`;

  const defaultTitle = isEnglish
    ? "Min Nail & Hair Salon — Herbal Head Spa & Nail Studio in Thu Duc"
    : "Min Nail & Hair - Salon Booking";
  const defaultDesc = isEnglish
    ? "Book herbal head spa, nail art, and premium hair care appointments online at Min Nail & Hair Salon in Thu Duc, Ho Chi Minh City."
    : "Ứng dụng đặt lịch Gội dưỡng sinh & Nail chuyên nghiệp tại Thủ Đức";
  const ogImg = `${baseUrl}/og-default.png`;

  const defaultMeta: Metadata = {
    metadataBase: new URL(baseUrl),
    title: defaultTitle,
    description: defaultDesc,
    manifest: "/manifest.json",
    alternates: { canonical: canonicalUrl, languages },
    icons: { apple: { url: "/icons/icon-192.png", sizes: "192x192" } },
    verification: { google: "5-bbSHXym4o0TiGGyyXltU9Wr3B9SqPa4gqeeTREh-o" },
    openGraph: {
      type: "website",
      locale: isEnglish ? "en_US" : "vi_VN",
      siteName: "Min Nail & Hair",
      title: defaultTitle,
      description: defaultDesc,
      url: canonicalUrl,
      images: [{ url: ogImg, width: 1200, height: 630, alt: defaultTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: defaultTitle,
      description: defaultDesc,
      images: [{ url: ogImg, alt: defaultTitle }],
    },
    appleWebApp: { capable: true, statusBarStyle: "default", title: "Min Salon" },
    robots: { index: true, follow: true },
  };

  if (isEnglish) {
    return defaultMeta;
  }

  try {
    const seo = await getSeoSettings();
    if (seo?.page_title) {
      const safeOg = seo.og_image_url && !seo.og_image_url.endsWith('.svg') ? seo.og_image_url : ogImg;
      const result: Metadata = {
        ...defaultMeta,
        title: seo.page_title || defaultMeta.title,
        description: seo.meta_description || defaultMeta.description,
        keywords: seo.meta_keywords || "",
        openGraph: {
          type: "website",
          locale: "vi_VN",
          siteName: "Min Nail & Hair",
          title: seo.page_title || defaultTitle,
          description: seo.meta_description || defaultDesc,
          url: canonicalUrl,
          images: [{ url: safeOg, width: 1200, height: 630, alt: seo.page_title || "Min Nail & Hair" }],
        },
        twitter: {
          card: "summary_large_image",
          title: seo.page_title || defaultTitle,
          description: seo.meta_description || defaultDesc,
          images: [{ url: safeOg, alt: seo.page_title || "Min Nail & Hair" }],
        },
      };
      return result;
    }
  } catch (e) {
    console.error("Error loading SEO metadata:", e);
  }

  return defaultMeta;
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const baseUrl = getBaseUrl();
  const { headers } = await import('next/headers');
  const hdrs = await headers();
  const locale = hdrs.get('x-locale');
  const lang = locale === 'en' ? 'en' : DEFAULT_LOCALE;

  return (
    <html
      lang={lang}
      className="antialiased font-sans text-gray-900 bg-gray-50"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>

        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://dpviknfsfgvkfyurhtpm.supabase.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        <link rel="preload" href="/fonts/NotoSans-Vietnamese.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/NotoSans-Latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/PlayfairDisplay-Vietnamese.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/PlayfairDisplay-Latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <link rel="apple-touch-icon" sizes="512x512" href="/icons/icon-512.png" />
        <link rel="icon" type="image/svg+xml" href="/icons/icon-192.svg" />
        <link rel="alternate icon" href="/icons/icon-192.png" type="image/png" />
        <meta name="mobile-web-app-capable" content="yes" /><meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Min Salon" />
        {process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}`}
              strategy="lazyOnload"
            />
            <Script id="google-analytics" strategy="lazyOnload">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}');`}
            </Script>
          </>
        )}
        <WebSiteSchema baseUrl={baseUrl} />
        <Analytics />
        <SpeedInsights />
        
      </head>

      <body className="antialiased font-sans text-gray-900 bg-gray-50" style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }} suppressHydrationWarning>
        <WebVitals />
        <ErrorBoundary>
          <Toaster position="top-right" richColors closeButton />
          <SkipLink />
          <div className="overflow-x-clip">
            <ThemeProvider>
              <ThemeBanner />
              <main id="main-content" tabIndex={-1}>{children}</main>
              <PwaSupport />
              <AnimeMascot />
            </ThemeProvider>
          </div>
        </ErrorBoundary>
      </body>
    </html>
  );
}
