-- Attendance SMS log: one row per member per shooting, so the "হাজিরা যুক্ত হয়েছে" SMS is never sent twice
CREATE TABLE IF NOT EXISTS public.attendance_sms_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  shooting_id UUID NOT NULL REFERENCES public.shootings(id) ON DELETE CASCADE,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, shooting_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_sms_log TO authenticated;
GRANT ALL ON public.attendance_sms_log TO service_role;
ALTER TABLE public.attendance_sms_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own attendance sms log" ON public.attendance_sms_log;
CREATE POLICY "own attendance sms log" ON public.attendance_sms_log FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
