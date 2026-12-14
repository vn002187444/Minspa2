-- Archive residual off-niche (Dance Studio / non-beauty) blog posts so only beauty/spa/nail/hair posts remain published.
UPDATE public.blogs
SET published = false,
    updated_at = now()
WHERE published = true
  AND (
    keywords ILIKE '%Min Dance Studio%'
    OR keywords ILIKE '%khiêu vũ%'
    OR title ILIKE '%Min Dance%'
    OR title ILIKE '%Học Nhảy%'
    OR title ILIKE '%Lớp Nhảy%'
    OR title ILIKE '%Lớp Học Nhảy%'
    OR title ILIKE '%Dance Fitness%'
    OR title ILIKE '%Zumba%'
    OR title ILIKE '%Jazz Funk%'
    OR title ILIKE '%Hip Hop%'
    OR title ILIKE '%Strip Dance%'
    OR title ILIKE '%Múa Đương Đại%'
    OR title ILIKE '%Múa Cổ Trang%'
    OR image_alt ILIKE '%chàng trai nhảy%'
    OR image_alt ILIKE '%nhảy giữa không trung%'
    OR slug ILIKE '%hoc-nhay%'
    OR slug ILIKE '%dance-fitness%'
    OR slug ILIKE '%zumba%'
    OR slug ILIKE '%jazz-funk%'
  );

-- Disable legacy dance cron config so off-niche posts are not regenerated into Min Nail & Hair blogs
UPDATE public.auto_seo_dance_config
SET enabled = false,
    updated_at = now()
WHERE id = 1;
