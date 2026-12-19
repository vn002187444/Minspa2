-- Wave 1 (W1-05 & W1-12): Lock down auto_seo_config RLS to service_role and use Vault CRON_SECRET for pg_cron triggers
ALTER TABLE IF EXISTS public.auto_seo_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_all" ON public.auto_seo_config;
CREATE POLICY "service_role_all" ON public.auto_seo_config
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON public.auto_seo_config FROM anon, authenticated;
GRANT ALL ON public.auto_seo_config TO service_role;

-- Update pg_cron SEO publish trigger to canonical domain + Vault Bearer token
CREATE OR REPLACE FUNCTION public.trigger_seo_publish()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  app_url text := 'https://spa.minds.io.vn';
  cron_secret text;
BEGIN
  SELECT decrypted_secret INTO cron_secret
  FROM vault.decrypted_secrets
  WHERE name = 'CRON_SECRET'
  LIMIT 1;

  IF cron_secret IS NULL OR cron_secret = '' THEN
    RAISE EXCEPTION 'CRON_SECRET not configured in Supabase Vault';
  END IF;

  PERFORM net.http_post(
    url := app_url || '/api/cron/seo-publish',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || cron_secret
    ),
    body := '{}'::jsonb
  );
  RETURN 'OK';
END;
$$;

-- Update pg_cron reminders trigger to authenticate via Vault CRON_SECRET (fixes 401 from x-supabase-cron)
CREATE OR REPLACE FUNCTION public.trigger_reminders_cron()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  app_url text := 'https://spa.minds.io.vn';
  cron_secret text;
BEGIN
  SELECT decrypted_secret INTO cron_secret
  FROM vault.decrypted_secrets
  WHERE name = 'CRON_SECRET'
  LIMIT 1;

  IF cron_secret IS NULL OR cron_secret = '' THEN
    RAISE EXCEPTION 'CRON_SECRET not configured in Supabase Vault';
  END IF;

  PERFORM net.http_get(
    url := app_url || '/api/cron/reminders',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || cron_secret
    )
  );
  RETURN 'OK';
END;
$$;

GRANT EXECUTE ON FUNCTION public.trigger_seo_publish() TO service_role;
GRANT EXECUTE ON FUNCTION public.trigger_reminders_cron() TO service_role;
