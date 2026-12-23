---
name: minspa
description: >-
  Min Nail & Hair Salon project knowledge base. Next.js 16 + Supabase + custom JWT auth. Use for all tasks related to this codebase — booking engine, admin, staff scheduling, SEO, marketing, monitoring, infrastructure.
---

# MinSpa Project Skill

## 1. Project Overview
- **Name:** Min Nail & Hair Salon
- **Active Workspace:** `G:\My Drive\Project\minspa` (Single-Repo; đã gỡ junction `Downloads\minspa` và clone cũ OneDrive ngày 23/12/2026)
- **Package Manager Policy:** `rule:pnpm:global_store` — dùng pnpm store chung `C:\Users\Admin\AppData\Local\pnpm\store\v11` (hoặc `npm --prefer-offline`)
- **Stack:** Next.js 16 (React 19) + Supabase (PostgreSQL) + TypeScript
- **Deploy:** Vercel (free tier)
- **Auth:** Custom JWT (NOT Supabase Auth) — `app/login/` + middleware
- **AI Tools:** Google Gemini (`gemini-3.1-flash-lite`) via `@google/genai`
- **Styling:** Tailwind CSS `3.4.1` + `motion` (`motion/react`) for animations

## 2. Critical Rules
1. **`database.sql` is the schema source of truth** — keep it in sync with all migration files. When adding tables/columns via migrations, also add them to `database.sql` (tables → RLS → Realtime). See section 10 for the sync checklist.
2. **Soft delete only** — use `is_active` or `deleted_at` columns, never DELETE FROM
3. **No SELECT \*** — always specify columns in queries
4. **Cycle Protocol (revised):** Audit first → Read UPGRADE_PLAN.md + AI_MAP.md → Read existing files for conventions → Code → Update docs (PLAN.md, UPGRADE_PLAN.md, SKILL.md) → `npm run build` verify → Commit
5. **Build check:** Must pass `npm run build` before any commit (TypeScript + 41 static pages). Run after EVERY batch of changes.
6. **File management:** Prefer editing existing files over creating new ones. Check git log / git diff before creating new files.
7. **Initial audit required:** At the start of any session, first audit the existing codebase to find orphan features (BE without FE UI), mojibake/encoding issues, and types that don't match reality.
8. **Batch parallel reads:** Read all relevant files in parallel at the start of a task to understand conventions and avoid type cascading errors.
9. **Types first:** Define interfaces/types before writing logic. Never use `any` as a function parameter type. If Supabase query returns unknown shape, define an interface.
10. **Form accessibility checklist:** Every form must have `htmlFor` on label + matching `id` on input. Every modal must have `useFocusTrap` with `ref={trapRef}` on the dialog container.
11. **No orphan migrations:** After applying a migration to Supabase, move the file to `scripts/archive/` or add `.applied` suffix — don't leave hanging files that create confusion about what has been applied.
12. **Single source of truth:** PLAN.md is the permanent project plan. UPGRADE_PLAN.md is the active execution plan. After completing a session, merge the results into PLAN.md and remove from UPGRADE_PLAN.md.
13. **Supabase features first:** Before writing code for any new feature, check `SUPABASE_FEATURES.md` (root) + `.agents/skills/minspa/SUPABASE_FEATURES.md` to see if Supabase đã có sẵn giải pháp. Ưu tiên pg_cron (schedule), pgmq (queue), Realtime (live update), Storage (file), pg_net (webhook) thay vì tự viết mới.
14. **PgBouncer compatibility:** Supabase pooler (port 6543) uses PgBouncer transaction mode. Multi-statement SQL may fail silently. Always use `DO $$ ... END $$;` blocks instead of multiple `;`-separated statements for complex operations (publication membership, conditional DDL, etc.). The `ALTER PUBLICATION ... ADD TABLE IF NOT EXISTS` syntax does NOT pass through PgBouncer — use a DO block with `pg_publication` + `pg_publication_rel` check instead.
15. **RLS + Realtime audit after migrations:** After applying any migration that adds new tables, immediately verify:
    - All new tables have `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`
    - Tables that need realtime subscriptions are added to `supabase_realtime` publication
    - `database.sql` is updated to reflect the new schema + RLS + Realtime status
    - Archive directory is cleaned (delete old migration files once merged into `database.sql`)
16. **Verify SQL before running:** Test DDL syntax in a safe way before applying to production. `CREATE INDEX IF NOT EXISTS`, `ALTER TABLE ... IF NOT EXISTS` are safe but `ALTER PUBLICATION ... ADD TABLE IF NOT EXISTS` is NOT universally supported (fails through PgBouncer). When in doubt, use a DO block with existence checks.

## 3. Auth System
- **Custom JWT** stored in `session` cookie (`httpOnly`, `secure`, `sameSite=lax`, 7d expiry)
- **Proxy (Middleware):** `proxy.ts` (Next.js 16 convention) — protects `/admin/*` and `/staff/*` with sliding session and JWT verification
- **Login:** `/app/login/actions.ts` (`loginUser`) — returns `{ success: true, redirect: dest }`, client redirects via `window.location.href` to ensure cookie flush
- **Logout:** Clear `session` cookie with `sameSite: 'lax'`
- **Admin bypass & info:** Route handler `/api/auth/me` as fallback
- **Password:** `lib/password.ts` with bcrypt hash (`verifyPassword` + `hashPassword`), strictly requires bcrypt hashes (`$2b$10$...`) with zero fallback to plaintext to prevent bypass.

## 4. Database Quick Ref (35 tables)
Main tables: `users`, `services` (có thêm `processing_minutes`), `appointments`, `appointment_services`, `audit_logs`, `blogs`, `blog_views`, `blog_stats`, `customers`, `treatment_packages`, `customer_packages`, `package_usage_logs`, `notifications`, `time_slot_locks`, `reviews`, `seo_settings`, `seo_articles`, `banner_settings`, `bank_settings`, `attendance`, `attendance_reminders_log`, `random_booking_reminders_log`, `unaccepted_booking_reminders_log`, `uncompleted_booking_reminders_log`, `staff_skills`, `auto_assign_logs`, `slot_limits`, `tasks`, `auto_seo_config`, `rate_limits`, `ai_cache`, `payroll_records`, `waitlist`, `customer_treatment_notes`, `newsletter_subscribers`

Migration-only tables (not in original `database.sql`): `staff_skills`, `auto_assign_logs`, `slot_limits`, `tasks`, `auto_seo_config`, `rate_limits`, `ai_cache`, `payroll_records` — these were added via migration files and synced back to `database.sql`.

Key conventions:
- `created_at`/`updated_at` timestamps (prefer `timezone('utc', now())`)
- `is_active` boolean for soft delete
- `staff_id` references `users(id)`
- `appointment_id` references `appointments(id)`
- Single-row config tables (`seo_settings`, `banner_settings`, `bank_settings`, `auto_seo_config`) use `CHECK (id = 1)`

## 5. Booking Engine
Flow: Select date → Select staff → Select services → Select time slot → Customer info → Confirm

Key logic (`lib/booking-engine.ts`):
- **Cascade Shift:** If service A (30min) + service B (60min) = total 90min → adjacent slots are locked
- **Time slots:** 9:00-20:30, 15min intervals
- **Staff timezone:** Vietnam (UTC+7)
- **Slot resolution:** `parseTime` helper with fallback logic

## 6. Notification & Monitoring
- **Realtime:** Supabase Realtime via `lib/realtime.ts` — listens for appointment changes
- **Push:** Web Push API via `utils/push.ts` + `app/api/subscribe/`
- **Email:** Resend via `lib/notify.ts` — reminder + marketing campaigns
- **Zalo OA:** Zalo Official Account via `lib/zalo.ts` — minibar notifications
- **Cron Marketing:** `app/api/cron/marketing/` — dormant >30 day push + birthday offers (bảo vệ CRON_SECRET)
- **Monitoring:** `/api/health` endpoint (Supabase connectivity), Sentry (`sentry.client.config.ts` + `sentry.server.config.ts` + `instrumentation.ts`)
- **Logger:** `lib/logger.ts` — `Sentry.captureException` for server errors, `logAuditAction` for audit trail
- **Error tracking:** `global-error.tsx`, `error.tsx` per route segment

## 7. File Management Rules
1. **Do not create new files** if existing files can be modified
2. **Check git log** before creating files — the file might have been deleted/renamed
3. **Use `scripts/debug/`** for one-time/utility scripts
4. **Use `scripts/tools/`** for reusable tooling scripts
5. **Archive old docs** in `docs/archive/`
6. **Source data** goes in `data/`, executable scripts in `scripts/`
7. **Types** go in `types/` or co-located with components (prefer co-located)
8. **Remove unused files** — check git log for deletion history

## 8. Key Files Reference
| File | Purpose |
|------|---------|
| `app/booking/` | Booking flow (6 steps) |
| `app/admin/` | Admin dashboard (incl. `components/TabCampaign.tsx` → tab CAMPAIGN) |
| `app/api/` | API routes (auth, booking, cron, marketing, health, etc.) |
| `components/` | React components (incl. `CampaignActivationButton.tsx`, `brand/`) |
| `lib/` | Shared utilities (auth, booking-engine, database, themes, etc.) |
| `scripts/` | Seed, migrate, backup |
| `types/` | TypeScript interfaces |
| `docs/brand/` | Brand tokens (`tokens.json`) + `BRAND_GUIDE.md` |
| `public/brand/logo/` | Logo variants (monogram/wordmark/badge SVG) |
| `public/icons/custom/` | Custom service icons (nail/herbal/massage SVG) |
| `public/cip/` | CIP mockups (business-card, appointment, voucher, menu, letterhead HTML) |
| `public/campaign/` | Pre-generated campaign assets (banners 1920x600+820x312, social 1080x1080, slides deck) |
| `docs/` | Documentation |
| `.agents/skills/` | AI skill files |
| `app/api/cron/` | Cron job endpoints (reminders, marketing, auto-assign) |

## 9. RLS & Realtime Reference

All 31 tables have RLS enabled ✅. Realtime publication `supabase_realtime` includes 8 tables:

| Table | Realtime | Why |
|-------|----------|-----|
| `appointments` | ✅ | Booking status updates (subscribe in Staff/Admin UI) |
| `appointment_services` | ✅ | Booking service details |
| `attendance` | ✅ | Staff check-in/out live updates |
| `auto_assign_logs` | ✅ | Auto-assignment events for staff UI |
| `notifications` | ✅ | In-app notification bell |
| `staff_skills` | ✅ | Staff skill/certificate assignments |
| `tasks` | ✅ | Staff task assignments |
| `time_slot_locks` | ✅ | Slot availability for booking |

Remaining 23 tables (no realtime): `ai_cache`, `attendance_reminders_log`, `audit_logs`, `auto_seo_config`, `bank_settings`, `banner_settings`, `blog_stats`, `blog_views`, `blogs`, `customer_packages`, `customers`, `package_usage_logs`, `random_booking_reminders_log`, `rate_limits`, `reviews`, `seo_articles`, `seo_settings`, `services`, `slot_limits`, `treatment_packages`, `unaccepted_booking_reminders_log`, `uncompleted_booking_reminders_log`, `users`

## 10. Current Status
- **All migrations consolidated** into `database.sql` (31 tables + unaccent extension/function/3 GIN indexes, all RLS enabled, 8 realtime)
- **No orphan migration files** — archive cleared, `migrations/` directory empty
- `scripts/run-migrations.mjs` — robust runner with per-statement execution + idempotent error tolerance
- `scripts/tools/monitor_queries.sql` — EXPLAIN ANALYZE perf tool (not a table to create)
- **All 86 items completed** across Sessions 1–16 (4 Khối chiến lược)
- **Khối 1 (Cleanup)** — 10/10 items ✅
- **Khối 2 (Security & Data)** — 18/18 items ✅ (incl. RLS, rate-limit, env validation, testing, analytics, notifications, backup, CI/CD)
- **Khối 3 (AI & Performance)** — 18/18 items ✅ (incl. Gemini schema, caching, Realtime, pg_cron migration, pgmq queue)
- **Khối 4 (UX Polish)** — 32/32 items ✅ (incl. PWA, SEO, accessibility, dynamic theming, marketing automation, monitoring)
- **Brand & Campaign (05-06/2026)** — Brand tokens (`docs/brand/tokens.json` + `BRAND_GUIDE.md`), 3 logo variants (`public/brand/logo/*.svg`), 3 custom icons (`public/icons/custom/*.svg`), 5 CIP mockups (`public/cip/*.html`), campaign system (`components/CampaignActivationButton.tsx` + `app/admin/components/TabCampaign.tsx` + `/admin?tab=CAMPAIGN`), pre-generated banners/social/slides (`public/campaign/banners/*.html`, `public/campaign/social/*.html`, `public/campaign/slides/deck.html`) với nút kích hoạt `min_campaign_active` + `data-campaign`
- **UPGRADE_PLAN.md** — Execution plan chính (đã hoàn thành toàn bộ)
- **PLAN.md** — Bản nháp tham khảo (giữ workflow + cycle protocol)
- **AI_MAP.md** — AI context map for file relationships

## 11. Critical Lessons (Session 12/2026)
1. **Vercel `env pull` che secret thành `[SENSITIVE]`:** Biến Sensitive trên Vercel chỉ trả chuỗi literal `[SENSITIVE]` khi kéo CLI. Trước khi nạp vào Supabase Vault hay MinPanel Vault, bắt buộc check `val && val !== '[SENSITIVE]' && val.length >= 16`; verify Vault bằng `bool_or(decrypted_secret = '[SENSITIVE]') = false` thay vì chỉ `COUNT(*) = 1`.
2. **ESM + `NODE_PATH` trên Node 22 CI (`scripts/e2e-smoke.mjs`):** Chạy `NODE_PATH=/tmp/pw-smoke/node_modules node scripts/e2e-smoke.mjs` bỏ qua `NODE_PATH` với `import { chromium } from 'playwright'` (`ERR_MODULE_NOT_FOUND`). Luôn dùng `createRequire(import.meta.url)('playwright')`.
3. **Next.js 16 i18n (`/en`) phải đồng bộ 3 điểm:** `proxy.ts` gắn header `x-locale`, **cả** `app/layout.tsx` (`<html lang={locale}>`) lẫn `app/page.tsx` (`title`, `canonical`, `og:locale`) phải đọc `headers().get('x-locale')` để tránh `<html lang="vi">` hoặc canonical trỏ nhầm về `/`.
4. **Không export helper nội bộ từ file `'use server'`:** Các hàm chỉ chạy server-side (như `notifyWaitlistForCancelledSlot`) phải đặt ở `lib/*-service.ts` không có `'use server'`; mọi action khách hàng (`push-actions.ts`, `notifications.ts`, `usePackageId`) phải kiểm tra RBAC hoặc HMAC `bookingToken` (`lib/booking-token.ts`) — không dùng SĐT thô làm bằng chứng xác thực.
5. **Di chuyển/xóa thư mục & OpenCode trên Google Drive (`G:\`):** Antigravity gắn cứng CWD theo cuộc trò chuyện — xóa/đổi tên workspace cũ làm hỏng `run_command` (cần mở **New Chat** ở `G:\My Drive\Project\minspa`). Trước khi xóa thư mục Windows, luôn kiểm tra `LinkType`/`Target` (tránh xóa nhầm qua Junction). Trên các repo thuộc `G:\My Drive\`, thêm `*.gdoc`, `*.gsheet`, `*.gslides` vào `.gitignore` để chặn vòng lặp snapshot của `opencode`.
6. **Bẫy PowerShell 5.1:** Không dùng tên biến `$home` (biến chỉ-đọc hệ thống). Khi sửa file `.md` chứa nhiều backtick, ghi script `.js` tạm thay vì truyền inline `node -e`.
