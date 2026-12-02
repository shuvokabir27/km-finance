-- Member verification badge: admin marks a member as verified, member sees the badge on their profile
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;
