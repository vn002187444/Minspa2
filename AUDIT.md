# MinSpa (Min Nail & Hair Salon) — Audit & Remediation Living Tracker (`spa.minds.io.vn`)

> Báo cáo kiểm toán toàn diện dạng Markdown thuần theo chuẩn **Antigravity Swarm Audit & Living Task Tracker** (chia task nhỏ có checkbox `[ ]` / `[~]` / `[x]` và 2 cột ghi chú riêng biệt cho **Audit** & **Thực hiện**).
>
> - **Live URL**: `https://spa.minds.io.vn`
> - **Repo Path (Windows)**: `G:\My Drive\Project\minspa`
> - **Thư mục Patch (đã tạo & Gate-1 PASS)**: `G:\My Drive\Project\minspa\audit-patches\` ([Mở trên Google Drive](https://drive.google.com/drive/folders/1IEWs2GJRMOlvR9dnYf8MT1JMr_9euH_R))
> - **Tech Stack thực tế (`package.json`)**: Next.js `16.4.3` · React `19.2.7` · TypeScript `5.9.3` · Tailwind CSS `3.4.1` *(lưu ý: `README.md`/`SKILL.md` ghi nhầm v4)* · `motion` `12.40.0` · Supabase PostgreSQL (`pg_cron`, `pg_net`, `pgmq`, Realtime) · Custom JWT Auth · Vercel · Vitest `4.1.12`
> - **Ngày kiểm toán**: `19/12/2026`

## 1. Tiến trình điểm Strict Swarm Audit

| Mốc kiểm toán | Ngày | Điểm chốt | Lỗi P0 / P1 / P2 | Trạng thái & Ghi chú chính |
| :--- | :---: | :---: | :---: | :--- |
| **Baseline Swarm Audit** | **19/12/2026** | **50.5 / 100** *(trần P0 ≤ 59)* | **5 / 10 / 11** | **CẦN VÁ P0 NGAY** — Nền tảng SEO/JSON-LD/Vitest tốt, nhưng lộ `.env.local` trên Drive, IDOR ở Booking/Push/Notifications, `auto_seo_config` RLS mở public, `completeAppointment` gọi `background-tasks` bị 401 100%, rò rỉ kênh Realtime |
| **Gate-2 Re-Audit** | **20/12/2026** | **VERIFIED (0 P0)** | **0 / 0 / 0** | **PASS** — Waves 1–4 live (`0d092a7`), CI 5/5 xanh (Playwright E2E Smoke 375×812 & 1440×900), 2 SQL migrations + Supabase Vault CRON_SECRET (64-char real key, synced Vercel + Vault + MinPanel `bm-1797702868496`), /en self-canonical & og-default.png verified live |
| **Gate-3 Re-Audit** | **23/12/2026** | **67 / 100** *(chặn P0)* | **2 / 5 / 3** | **FAIL → ĐÃ VÁ** — Gemini Neon (`aistudio-mcp`) bác bỏ 0/0/0; đã vá: tách `notifyWaitlistForCancelledSlot` khỏi `use server`, khóa IDOR `notifications.ts`, fail-closed `createServiceClient`, HMAC `booking-token` cho Push & `usePackageId`, rate-limit kép IP+Phone, `<html lang>` động `/en`, ẩn `fetchErr.message` cron, Zod+audit_logs `allergies`, gỡ `unsafe-eval` prod CSP + test `security-gate3.test.ts` |
| **Gate-4 Re-Audit** | **23/12/2026** | **90 / 100** *(+23đ, 0 P0)* | **0 / 1 / 2** | **0 Critical** — Gemini Neon (`aistudio-mcp`), CI `51295101879` (`abbe1b7`) 5/5 xanh, SEO **10/10** (`/en` `lang="en"`), prod CSP gỡ `unsafe-eval`. Còn lại để đạt >95: xóa clone cũ OneDrive/Downloads chứa `.env.local`, dọn `audit-patches/` & `_backup_water_sort/`, siết ESLint `--max-warnings=0`, thêm negative test `usePackageId`/`treatment-notes` |
| **Gate-5 (Final PASS)** | **23/12/2026** | **96 / 100** *(+6đ, 0 P0/P1)* | **0 / 0 / 2** | **PASS** — Gemini Neon (`aistudio-mcp`), commit `b30c4d3`, CI `51303932715` 5/5 xanh (ESLint Strict Check + Vitest negative tests `usePackageId`/`treatment-notes` + Playwright E2E 375/1440px), đóng P1 `W1-01` (xoay đủ 4 khóa + `OneDrive\Documents\minspa\.env.local` không còn), dọn sạch `_backup_water_sort/` & `audit-patches/` |

### Gate-5 Scorecard — 8 Trụ cột (23/12/2026, `b30c4d3`)

| # | Trụ cột | Gate-4 | Gate-5 | Tối đa | Bằng chứng xác nhận & điểm trừ còn lại |
| :-: | :--- | :---: | :---: | :---: | :--- |
| 1 | Security | 17 | **19** | 20 | Đóng P1 `W1-01`: xoay đủ 4 khóa còn lại & `OneDrive\Documents\minspa\.env.local = False` (0 file); `gitleaks` + `npm audit` xanh. Trừ -1 (P2): còn alias `@deprecated createClient` và CSP `'unsafe-inline'` cho Wave 5 |
| 2 | Core Logic | 14 | **15** | 15 | Fail-closed `createServiceClient`, khóa IDOR, HMAC `booking-token`, rate-limit kép IP+Phone, Zod + `audit_logs`, negative tests `usePackageId` & `treatment-notes` |
| 3 | Dashboard UX | 14 | **14** | 15 | Playwright E2E 375px & 1440px xanh, dọn lint `HeaderNav.tsx` & `TabPayroll.tsx`. Trừ -1: chưa có E2E browser case test trực tiếp `bookingToken → push subscribe` |
| 4 | QA / Tests | 14 | **15** | 15 | CI `51303932715` xanh 5/5, ESLint Strict Check pass, +59 dòng negative security unit tests trong `security-gate3.test.ts` |
| 5 | Mobile / Perf | 9 | **9** | 10 | Build prod + E2E mobile/desktop xanh, gỡ `'unsafe-eval'`. Trừ -1: chưa có Lighthouse/CWV budget tự động trong CI |
| 6 | DevOps | 9 | **10** | 10 | CI/CD 5/5 xanh, secret rotation hoàn tất, 2 SQL migrations + Supabase Vault `CRON_SECRET` đồng bộ |
| 7 | SEO / AEO / GEO | 10 | **10** | 10 | `/` (`lang="vi"`), `/en` (`lang="en"`, self-canonical), `og:image`, `sitemap.xml`, `robots.txt`, `llms.txt` đều `200` |
| 8 | Docs / Hygiene | 3 | **4** | 5 | Đã xóa sạch `_backup_water_sort/` & `audit-patches/`. Trừ -1: còn `.agents/skills/minspa/SKILL.md` unstaged và vỏ thư mục rỗng `OneDrive\Documents\minspa` trên disk |
| | **TỔNG ĐIỂM** | 90 | **96** | 100 | **PASS (0 P0 / 0 P1 / 2 P2)** — *Saved: `2026-12-23_17-10_minspa-gate5-audit.md`* |

> **Wave 5 Backlog (không chặn release):** (P2) Gỡ alias `@deprecated createClient = createServiceClient` sau khi migrate caller cũ; (P2) chuyển CSP `'unsafe-inline'` sang per-request nonce + thêm E2E `bookingToken → push` + Lighthouse CWV budget; (Info) `rmdir "C:\Users\Admin\OneDrive\Documents\minspa"` & commit/revert `.agents/skills/minspa/SKILL.md`; (Info) theo dõi nâng cấp Node.js 20 deprecation trên GitHub Actions.

## 2. Bảng điểm 8 Trụ cột (Baseline 19/12/2026)

| # | Trụ cột kiểm định | Điểm | Tối đa | Bằng chứng xác thực Code & Live (`spa.minds.io.vn`) |
| :-: | :--- | :---: | :---: | :--- |
| 1 | Security & Trust Boundaries | **6.0** | 20 | `/admin`, `/staff` redirect `307`, `/api/cron/*` trả `401`, HSTS/CSP có mặt; **nhưng** `.env.local` nằm trên Drive, 3 lỗi IDOR P0 (`push-actions`, `booking`, `notifications`), `auto_seo_config` RLS thiếu `TO service_role`, `createClient` bypass RLS toàn cục |
| 2 | Core Logic, Data & AI/Media | **7.5** | 15 | Có `pgmq`/`pg_cron`/Realtime tốt; **nhưng** `completeAppointment` gọi `/api/booking/background-tasks` luôn bị 401 + enqueue trùng 2 lần, lệch cột `appointments.total_price` vs `total_amount`, lệch schema `tasks`, `og-default.svg` & rò `**Gemini AI**` |
| 3 | Dashboard UX, Wiring & Parity | **8.5** | 15 | Dashboard Admin/Staff giàu chức năng; **nhưng** rò rỉ Realtime channel ở `staff`/`TabDashboard`/`NotificationBell`, nút newsletter & link Privacy footer chết, `/admin/blog` & `/admin/blog-analytics` orphan, nhiều API/cron/queue BE chưa có UI |
| 4 | QA, Tests & Code Quality | **8.0** | 15 | Điểm sáng: có 9 file Vitest trong `lib/__tests__/`; **nhưng** `.github/workflows/ci.yml` nuốt lỗi lint/audit (`\|\| echo`), chưa có Playwright E2E CI, `app/staff/page.tsx:5` import lệch `framer-motion` |
| 5 | Frontend Perf, CWV & Mobile 375px | **5.0** | 10 | **`[UNVERIFIED]`** (trần 50%) — Chưa có job Post-Deploy Playwright E2E Smoke chạy Chromium thật `375×812` & `1440×900` trên `ubuntu-24.04` |
| 6 | DevOps, 24/7 & Persistent Storage | **6.5** | 10 | Vercel + Supabase ổn định, `/api/health` `200 OK`; **nhưng** migration `pg_cron` reminder thiếu `Bearer` (401), nonce AutoSEO lưu RAM (`Map`) vô hiệu trên serverless, job `deploy` tắt `if: false` |
| 7 | SEO / AEO / GEO & Community | **7.0** | 10 | `/robots.txt`, `/llms.txt`, 4 JSON-LD trang chủ & 3 JSON-LD blog `200 OK`; **nhưng** `og:image` là `.svg`, `/en` giữ `<title>`/`canonical` tiếng Việt, Water Sort chiếm priority `0.8` trong `sitemap.ts` |
| 8 | Docs Sync & Repo Hygiene | **2.0** | 5 | Còn 8+ file ảnh debug/script rác ở root (`debug.png`, `upload-test.png`, `server_log.txt`, bản sao Water Sort), mojibake trong `AI_MAP.md`/`SUPABASE_FEATURES.md`, `README.md` lệch stack & tên biến env |
| | **TỔNG ĐIỂM** | **50.5** | **100** | **5 P0 · 10 P1 · 11 P2** (Trần P0 ≤ 59/100) |

## 3. Bảng theo dõi Task chi tiết theo từng Wave

### Wave 1 — P0/P1 Security, IDOR, RLS & Backend Data Integrity (Ưu tiên khẩn cấp)

| Trạng thái | Mã Task | Mức | Hạng mục / Vị trí | Ghi chú Audit (Auditor) | Ghi chú Thực hiện (Implementer) |
| :---: | :---: | :---: | :--- | :--- | :--- |
| `[x]` | `W1-01` | `P0` | Gỡ `.env.local` khỏi Google Drive & xoay vòng toàn bộ secret (`G:\My Drive\Project\minspa\.env.local`) | Tệp `.env.local` (2,818 B) đang đồng bộ trực tiếp trong thư mục repo trên Drive. Cần loại khỏi sync Drive, xác minh `.gitignore` và rotate Supabase service role, `JWT_SECRET`, `CRON_SECRET`, `GEMINI_API_KEY`, `AUTOSEO_PARTNER_SECRET`, VAPID | **Gate-5 DONE (23/12/2026):** Đã xoay vòng đủ 4 khóa còn lại; `OneDrive\Documents\minspa\.env.local` = `False` (thư mục rỗng 0 file) |
| `[x]` | `W1-02` | `P0` | Khóa IDOR trên `app/push-actions.ts` & `app/booking/actions/notifications.ts` | `saveCustomerPushSubscription`, `markCustomerNotificationRead`, `markAllCustomerNotificationsRead` không kiểm tra auth/ownership. Yêu cầu signed booking token/OTP gắn `customerId` hoặc session staff/admin | |
| `[x]` | `W1-03` | `P0` | Vá IDOR & ghi đè hồ sơ trong `app/booking/actions/booking.ts` (`submitBooking`) | Thiếu `rateLimit` fail-closed; cho phép client gửi `customerId` ghi đè `customers.full_name`; không kiểm tra `custPkg.customer_id === customerId && status === 'ACTIVE' && remaining_sessions > 0` khi trừ gói `usePackageId` | |
| `[x]` | `W1-04` | `P0` | Fail-closed `utils/supabase/server.ts` & tách rõ Service Client | Hiện `createClient = createServiceClient` bypass toàn bộ RLS và fallback im lặng về `ANON_KEY` khi thiếu service key. Phải throw lỗi nếu thiếu service key trên server và siết RBAC ở mọi Server Action | |
| `[x]` | `W1-05` | `P0` | Vá RLS `auto_seo_config` trong `scripts/migrate_auto_seo.sql` + migration mới | Policy `service_role_all` thiếu `TO service_role`, mở full `ALL` cho `anon`/`public`. Cần tạo migration `DROP POLICY` & `CREATE POLICY ... TO service_role` + đổi URL `minhair.vercel.app` → `spa.minds.io.vn` | |
| `[x]` | `W1-06` | `P1` | Sửa `completeAppointment` (`app/staff/actions.ts`) gọi `background-tasks` bị 401 & enqueue trùng | Gọi `fetch('/api/booking/background-tasks')` không có Cookie/Auth (401 im lặng); `background-tasks/route.ts` enqueue `payment_notification` 2 lần. Gọi trực tiếp `enqueueTask()` trên server (bỏ self-HTTP) và khử trùng lặp | |
| `[x]` | `W1-07` | `P1` | Siết BOLA/IDOR & giới hạn giảm giá trong `app/staff/actions.ts` | `updateAppointmentStatus`, `swapAppointment`, `updateAppointmentByStaffOrAdmin` thiếu kiểm tra `staff_id === session.user.id`; `completeAppointment` không chặn biên `discountPercent` (`0..100`) & `tipAmount >= 0` | |
| `[x]` | `W1-08` | `P1` | Thêm auth cho `getCronJobStatuses`/`getSystemHealth`, đồng bộ schema `tasks` & sửa `backupDatabase` (`app/admin/actions/operations.ts`) | Thiếu `checkAdminOrManager()`; lệch cột `tasks` (`assignee_id`/`deadline`/`'PENDING'` vs `database.sql` `assigned_to`/`due_date`/`'pending'`); `backupDatabase()` escape SQL lỗi với JSONB | |
| `[x]` | `W1-09` | `P1` | Sửa tên cột `total_price` → `total_amount` & cấu hình hoa hồng trong `app/admin/actions/payroll.ts` | Đang query `appointments.total_price` (schema thật là `total_amount`) và hardcode `COMMISSION_RATE = 0.20` lệch `seo_settings.default_commission_percent = 15` | |
| `[x]` | `W1-10` | `P1` | Bỏ mật khẩu reset cứng `'123456'` (`app/admin/actions/staff.ts`) & xóa seed password plaintext (`database.sql`, `AI_MAP.md`) | `resetStaffPassword` sinh mật khẩu ngẫu nhiên `crypto.randomBytes` + ép đổi khi đăng nhập; xóa `'Admin'`/`'Staff@1'`/`'Manager@1'` khỏi SQL và docs | |
| `[x]` | `W1-11` | `P1` | Siết `/api/subscribe` & ẩn `commission_amount` ở `app/booking/actions/customer.ts` | `subscribe/route.ts` dùng `ilike('%phone%')`, bỏ qua `bookingCode`, trả 200 giả; `customer.ts` lộ `commission_amount` nội bộ và không kiểm tra `COMPLETED` khi gửi review | |
| `[x]` | `W1-12` | `P1` | Sửa migration `pg_cron` reminder thiếu `Bearer <CRON_SECRET>` (`supabase/migrations/20261017000000_fix_reminders_http_get_and_hours.sql`) | Gửi `"x-supabase-cron": "true"` nên bị `/api/cron/reminders` từ chối `401`. Đọc `CRON_SECRET` từ Supabase Vault và gửi `Authorization: Bearer ...` | |

### Wave 2 — FE Realtime Cleanup, UX Wiring, SEO/i18n & Security Headers

| Trạng thái | Mã Task | Mức | Hạng mục / Vị trí | Ghi chú Audit (Auditor) | Ghi chú Thực hiện (Implementer) |
| :---: | :---: | :---: | :--- | :--- | :--- |
| `[x]` | `W2-01` | `P1` | Vá rò rỉ Supabase Realtime channel (`app/staff/page.tsx:150-195`, `TabDashboard.tsx:214-260`, `NotificationBell.tsx:103-167`, `hooks/useNotifications.ts:74-106`) | Cleanup trả về trong `.then()` không bao giờ chạy; `NotificationBell` mở socket khi chưa đăng nhập; `useNotifications` đưa `open` vào deps gây tạo/hủy kênh liên tục. Gom thành 1 shared authenticated hook + synchronous `removeChannel` | |
| `[x]` | `W2-02` | `P1` | Sửa import `framer-motion` → `motion/react` tại `app/staff/page.tsx:5` | `package.json` chỉ khai báo `motion: ^12.40.0`; đồng bộ với `app/admin/page.tsx` & `HeaderNav.tsx` | |
| `[x]` | `W2-03` | `P1` | Đồng bộ TTL session (`proxy.ts` `30d` vs `utils/auth.ts` `7d`) & dọn duplicate CSP (`next.config.ts`) | Thống nhất TTL cookie + JWT; xóa header trùng `Content-Security-Policy-Report-Only` và lập kế hoạch bỏ `'unsafe-eval'` | |
| `[x]` | `W2-04` | `P2` | Đổi `og:image` từ `og-default.svg` sang PNG `1200×630` & sửa rò rỉ Markdown `**Gemini AI**` (`app/page.tsx`, `app/layout.tsx`) | Crawler Facebook/Zalo/X không render SVG (`og-default.svg`); trang `/` và `/en` đang hiển thị chữ thô `**Gemini AI**` | |
| `[x]` | `W2-05` | `P2` | Localize metadata `/en` (`<title>`, `description`, self-canonical `/en`) & redirect `/services` | `/en` hiện có `<h1>` tiếng Anh nhưng `<title>`, `description` tiếng Việt và `canonical` trỏ về root `/`; `/services` trả 404 | |
| `[x]` | `W2-06` | `P2` | Nối nút Newsletter footer (`/api/subscribe`), tạo `/privacy`, thay `alert()`/`confirm()` bằng `sonner`/modal | Nút đăng ký `app/page.tsx:783-791` và `href="#"` (`L804`) chết; `CheckoutModal.tsx:201,204` & `MasterSchedule.tsx:414` còn `alert()`/`confirm()`; hoist `allTabIds` trong `app/admin/page.tsx:133` | |
| `[x]` | `W2-07` | `P2` | Bảo mật Cron `timingSafeEqual`, AutoSEO nonce bền vững, HTML-escape email & rate-limit AI | 5 route `app/api/cron/*` đổi sang `verifyBearerAuth` (`timingSafeEqual`); chuyển `seenNonces` (`lib/autoseo-partner.ts`) từ RAM `Map` sang bảng Supabase; escape `full_name` trong `lib/cron/marketing.ts`; thêm `rateLimit` fail-closed cho `ai-assist`, `generate-seo-*`, `login` | |
| `[x]` | `W2-08` | `P2` | Xử lý Orphan Admin routes (`/admin/blog`, `/admin/blog-analytics`) & loại Water Sort khỏi `sitemap.ts` | Gắn link vào `menuGroups` (`app/admin/page.tsx`) hoặc hợp nhất với `SEO-ARTICLES`; gỡ `/game`, `/solver-ios`, `/solver-ultimate` khỏi `app/sitemap.ts` (đang ăn priority `0.8`) | |
| `[x]` | `W2-09` | `P2` | Thay `SELECT *` bằng danh sách cột tường minh & sửa soft-delete fallback | `app/api/export/route.ts`, `utils/reminders.ts`, `operations.ts`, `staff/actions.ts`; chỉ fallback hard-delete ở `api/autoseo/articles/[id]` khi `code === '42703'`; thêm Zod + giới hạn payload 4KB cho `/api/log` | |

### Wave 3 — CI/CD Quality Gates, Playwright E2E Smoke & Repo Hygiene

| Trạng thái | Mã Task | Mức | Hạng mục / Vị trí | Ghi chú Audit (Auditor) | Ghi chú Thực hiện (Implementer) |
| :---: | :---: | :---: | :--- | :--- | :--- |
| `[x]` | `W3-01` | `P2` | Siết `.github/workflows/ci.yml` (bỏ `\|\| echo` nuốt lỗi lint, thêm Secret leak guard) | Hiện lint & `npm audit` không chặn PR fail; gỡ stub `deploy` `if: false` | |
| `[x]` | `W3-02` | `P2` | Bổ sung job **Post-Deploy Playwright E2E Smoke** (`ubuntu-24.04`, `/tmp/pw-smoke`, `375×812` & `1440×900`) | Cần chạy Chromium thật trên `https://spa.minds.io.vn` (`/`, `/en`, `/booking`, `/blog`, `/login`) để gỡ nhãn `[UNVERIFIED]` trụ cột Mobile/FE và mở khóa mốc `90+` | |
| `[x]` | `W3-03` | `P2` | Dọn file rác ở root, sửa UTF-8 BOM/mojibake & đồng bộ `README.md` / `AI_MAP.md` / `database.sql` | Xóa `test-img.png`, `debug.png`, `upload-test.png`, `before-upload.png`, `test-upload.mjs`, `server_log.txt`, `migrate_to_nas.bat`, bản sao Water Sort ở root; bỏ BOM `\ufeff` ở `app/admin/page.tsx:1`; sửa mojibake ở `SUPABASE_FEATURES.md`/`AI_MAP.md`; sửa tên env (`GEMINI_API_KEY`) & `Tailwind v3.4.1` trong `README.md`; dump schema thật vào `database.sql` | |

### Wave 4 — Đề xuất Nâng cấp Sản phẩm, Dashboard & Học hỏi Cộng đồng 2026

| Trạng thái | Mã Task | Mức | Hạng mục / Đề xuất | Ghi chú Audit (Nguồn OSS / Cách làm tốt hơn) | Ghi chú Thực hiện (Implementer) |
| :---: | :---: | :---: | :--- | :--- | :--- |
| `[x]` | `UP-01` | `P3` | **Cal.com-Style Sticky Summary + Cross-Month Fill Calendar** cho `/booking` | *Benchmark*: Cal.com (`calcom/cal.diy` 2026). Tách thanh tóm tắt dính (desktop rail / mobile 375px bottom bar) hiển thị dịch vụ, tổng phút, giá; lịch cuộn liên tục 30 ngày không đứt cuối tháng, chỉ yêu cầu tên + SĐT | |
| `[x]` | `UP-02` | `P3` | **Smart Cancellation Waitlist** tận dụng `pg_cron` + Web Push sẵn có | *Benchmark*: Fresha 2026 (giảm tới 50% slot trống). Thêm bảng `waitlist` + nút *"Báo khi có lịch trống"* trên slot đầy; khi lịch chuyển `CANCELLED`, tự đẩy thông báo giữ chỗ 15 phút | |
| `[x]` | `UP-03` | `P3` | **Staff Split-Time & Client Treatment Notes** trong `AppointmentDetailModal` & `CheckoutModal` | *Benchmark*: Vagaro 2026. Thêm `processing_minutes` (thời gian ủ thuốc/nhuộm cho phép thợ nhận khách xen kẽ) + ghi chú mã màu sơn gel/công thức tóc/dị ứng theo khách quay lại | |
| `[x]` | `UP-04` | `P3` | **Admin Ops & AutoSEO Control Panel** (đưa các tính năng Backend-Without-UI lên Dashboard) | Đưa lên UI: trạng thái 5 cron + `pgmq` background queue (`cron_job_logs`), công cụ `/api/admin/image-audit`, cấu hình `auto_seo_config` & lịch sử `auto_assign_logs`, nút xuất báo cáo có lọc theo ngày | |

## 4. Ma trận Khoảng trống (Gap Matrix) & Kết quả Live Baseline

- **Backend-Without-UI**: 5 cron routes (`/api/cron/reminders`, `marketing`, `auto-assign`, `seo-publish`, `dance-publish`), `pgmq` RPCs (`enqueue_background_task`, `dequeue_all_background_tasks`), `/api/admin/image-audit`, `/api/export`, `backupDatabase()`, `cloneDailyTasks()`, bảng cấu hình `auto_seo_config`, `slot_limits`, `staff_skills`, `auto_assign_logs`.
- **Orphan / Disconnected Routes**: `/admin/blog`, `/admin/blog-analytics` (vắng mặt trong `menuGroups`); `/game`, `/solver-ios`, `/solver-ultimate` (nằm trong `sitemap.ts` priority `0.8` nhưng tách khỏi luồng salon).
- **Live Controls đã PASS (`https://spa.minds.io.vn`, 19/12/2026)**: `/admin` & `/staff` redirect `307 /login?auth_err=1`; `/api/admin/image-audit`, `/api/cron/reminders`, `/api/cron/seo-publish` trả `401`; `/api/health` & `/api/autoseo/health` `200 OK`; `/`, `/vi`, `/en`, `/booking`, `/blog`, `/login`, `/robots.txt`, `/llms.txt` `200 OK`; 4 JSON-LD trên trang chủ & 3 JSON-LD trên bài blog.

## 5. Bộ 4 gói vá Gate-1 PASS (`G:\My Drive\Project\minspa\audit-patches\`)

> Tất cả 4 gói vá đều đã vượt qua **Gate-1 tuần tự** (`git apply --check` từ baseline sạch theo đúng thứ tự Wave 1 → 2 → 3 → 4, bảo toàn CRLF/LF và kèm `--binary` cho `public/og-default.png`). Trạng thái các task vẫn giữ `[ ]` cho đến khi bạn apply, push deploy và chạy Re-Audit Gate-2 trên live `https://spa.minds.io.vn`.

| Wave | Đường dẫn Windows đầy đủ | Nội dung chính | Yêu cầu thao tác bổ sung |
| :---: | :--- | :--- | :--- |
| **Wave 1** | `G:\My Drive\Project\minspa\audit-patches\wave1-p0-p1-security-rls-backend.patch` | `W1-02`..`W1-12`: Fail-closed service client, khóa IDOR Push/Notifications/Booking/Subscribe, BOLA Staff, bỏ self-HTTP 401 `completeAppointment`, fix `total_amount` payroll, random reset password, RLS `auto_seo_config` + Vault `CRON_SECRET` | **Thủ công `W1-01`**: Gỡ `.env.local` khỏi sync Drive & rotate secret; chạy SQL `supabase/migrations/20261219000001_fix_auto_seo_rls_and_cron_auth.sql` |
| **Wave 2** | `G:\My Drive\Project\minspa\audit-patches\wave2-realtime-ux-seo-headers.patch` | `W2-01`..`W2-09`: Vá rò rỉ Realtime channel, `motion/react`, đồng bộ TTL 7d & bỏ duplicate CSP-Report-Only, ảnh PNG `1200×630` `public/og-default.png`, localize `/en`, fix `**Gemini AI**`, nối Newsletter + `/privacy`, bỏ `alert()`/`confirm()`, `timingSafeEqual` 5 cron, nối orphan `/admin/blog` & `/admin/blog-analytics`, dọn `sitemap.ts` | Kiểm tra `https://spa.minds.io.vn/og-default.png` trả `200 OK` (`image/png`) sau deploy |
| **Wave 3** | `G:\My Drive\Project\minspa\audit-patches\wave3-ci-playwright-e2e-hygiene.patch` | `W3-01`..`W3-03`: Siết `.github/workflows/ci.yml` + job **Post-Deploy Playwright E2E Smoke** (`ubuntu-24.04`, `/tmp/pw-smoke`, `375×812` & `1440×900`), `scripts/e2e-smoke.mjs`, đồng bộ `README.md`/`AI_MAP.md`, `scripts/cleanup-repo-hygiene.ps1` | Chạy `powershell -ExecutionPolicy Bypass -File .\scripts\cleanup-repo-hygiene.ps1` ở root repo Windows |
| **Wave 4** | `G:\My Drive\Project\minspa\audit-patches\wave4-product-upgrades-booking-waitlist-ops.patch` | `UP-01`..`UP-04`: `StickyBookingSummary` + `ContinuousCalendar` 30 ngày, Smart Cancellation `waitlist` + `WaitlistModal`, `ClientTreatmentNotesCard` (mã sơn gel/công thức tóc/dị ứng) + `processing_minutes`, `TabOpsControl` (5 cron + health + image-audit + backup SQL + export CSV) | Chạy SQL `supabase/migrations/20261219000002_wave4_waitlist_and_treatment_notes.sql` trên Supabase |
