-- Wave 4 (UP-02 & UP-03): Smart Cancellation Waitlist, Staff Split-Time (processing_minutes), and Client Treatment Notes

-- 1. Smart Cancellation Waitlist table (Fresha 2026 pattern)
CREATE TABLE IF NOT EXISTS public.waitlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  desired_date DATE NOT NULL,
  desired_time VARCHAR(10) NOT NULL,
  service_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  staff_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'NOTIFIED', 'BOOKED', 'EXPIRED')),
  notified_at TIMESTAMPTZ,
  hold_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_waitlist_date_status ON public.waitlist (desired_date, status);
ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "waitlist_service_role_all" ON public.waitlist;
CREATE POLICY "waitlist_service_role_all" ON public.waitlist
  FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON public.waitlist FROM anon, authenticated;
GRANT ALL ON public.waitlist TO service_role;

-- 2. Staff Split-Time support on services (Vagaro 2026 pattern: chemical/dye processing gap)
ALTER TABLE IF EXISTS public.services
  ADD COLUMN IF NOT EXISTS processing_minutes INTEGER NOT NULL DEFAULT 0;

-- 3. Client Treatment Notes (gel color code, hair dye formula, allergy alerts)
CREATE TABLE IF NOT EXISTS public.customer_treatment_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_phone TEXT NOT NULL UNIQUE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE CASCADE,
  gel_color_code TEXT DEFAULT '',
  hair_formula TEXT DEFAULT '',
  allergies TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.customer_treatment_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "treatment_notes_service_role_all" ON public.customer_treatment_notes;
CREATE POLICY "treatment_notes_service_role_all" ON public.customer_treatment_notes
  FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON public.customer_treatment_notes FROM anon, authenticated;
GRANT ALL ON public.customer_treatment_notes TO service_role;

-- 4. Newsletter subscribers table (used by Wave 2 /api/newsletter)
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "newsletter_service_role_all" ON public.newsletter_subscribers;
CREATE POLICY "newsletter_service_role_all" ON public.newsletter_subscribers
  FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON public.newsletter_subscribers FROM anon, authenticated;
GRANT ALL ON public.newsletter_subscribers TO service_role;
