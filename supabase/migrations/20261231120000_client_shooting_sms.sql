-- Client phone number, and a per-shooting marker so the "new shooting" SMS is never sent twice
ALTER TABLE public.channels
  ADD COLUMN IF NOT EXISTS phone text;

ALTER TABLE public.shootings
  ADD COLUMN IF NOT EXISTS client_sms_at timestamptz;
