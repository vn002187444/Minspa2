import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = (process.env.BASE_URL || 'https://spa.minds.io.vn').replace(/\/+$/, '');
const ROUTES = ['/', '/en', '/booking', '/blog', '/login', '/privacy'];
const VIEWPORTS = [
  { name: 'mobile-375', width: 375, height: 812 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

async function run() {
  const browser = await chromium.launch({ headless: true });
  const failures = [];

  try {
    // 1. Verify OG image PNG & security headers
    const homeRes = await fetch(`${BASE_URL}/`);
    const requiredHeaders = [
      'content-security-policy',
      'strict-transport-security',
      'x-frame-options',
      'x-content-type-options',
      'referrer-policy',
      'permissions-policy',
    ];
    for (const h of requiredHeaders) {
      if (!homeRes.headers.get(h)) {
        failures.push(`Missing security header on /: ${h}`);
      }
    }
    const ogRes = await fetch(`${BASE_URL}/og-default.png`);
    if (ogRes.status !== 200 || !(ogRes.headers.get('content-type') || '').includes('image/png')) {
      failures.push(`/og-default.png check failed: status=${ogRes.status}, ct=${ogRes.headers.get('content-type')}`);
    }

    // 2. Crawl routes across mobile & desktop viewports
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      for (const route of ROUTES) {
        const page = await context.newPage();
        const consoleErrors = [];
        const pageErrors = [];
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', (err) => pageErrors.push(err.message));

        const res = await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 30000 });
        if (!res || res.status() >= 400) {
          failures.push(`[${vp.name}] ${route} returned HTTP ${res?.status()}`);
        }

        const metrics = await page.evaluate(() => {
          const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
          const brokenImgs = Array.from(document.querySelectorAll('img')).filter(
            (img) => img.complete && img.naturalWidth === 0
          ).length;
          const rawMarkdownLeak = document.body.innerText.includes('**Gemini AI**');
          return { overflow, brokenImgs, rawMarkdownLeak };
        });

        if (metrics.overflow) failures.push(`[${vp.name}] ${route} has horizontal overflow`);
        if (metrics.brokenImgs > 0) failures.push(`[${vp.name}] ${route} has ${metrics.brokenImgs} broken image(s)`);
        if (metrics.rawMarkdownLeak) failures.push(`[${vp.name}] ${route} leaks raw **Gemini AI** markdown`);
        if (pageErrors.length > 0) failures.push(`[${vp.name}] ${route} pageErrors: ${pageErrors.join('; ')}`);
        if (consoleErrors.length > 0) {
          console.warn(`[WARN][${vp.name}] ${route} console errors:`, consoleErrors);
        }
        await page.close();
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }

  if (failures.length > 0) {
    console.error('E2E SMOKE FAILED:\n - ' + failures.join('\n - '));
    process.exit(1);
  }
  console.log(`E2E SMOKE PASSED across ${ROUTES.length} routes x ${VIEWPORTS.length} viewports on ${BASE_URL}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
