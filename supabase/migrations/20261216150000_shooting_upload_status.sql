-- Upload manager: a member with can_manage_uploads can mark each shooting's natok as uploaded from their dashboard
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS can_manage_uploads boolean NOT NULL DEFAULT false;

ALTER TABLE public.shootings
  ADD COLUMN IF NOT EXISTS is_uploaded boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS uploaded_at timestamptz,
  ADD COLUMN IF NOT EXISTS upload_link text,
  ADD COLUMN IF NOT EXISTS upload_updated_by text;
