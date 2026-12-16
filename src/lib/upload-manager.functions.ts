import { createServerFn } from "@tanstack/react-start";

/**
 * আপলোড ম্যানেজার — যে সদস্যকে অ্যাডমিন এই দায়িত্ব দেন (members.can_manage_uploads),
 * তিনি নিজের ড্যাশবোর্ড থেকে সব শুটিংয়ের তালিকা দেখতে ও নাটক আপলোড হয়েছে কিনা আপডেট করতে পারেন।
 */
export type UploadShooting = {
  id: string;
  name: string;
  shoot_date: string;
  channel: string | null;
  director: string | null;
  is_uploaded: boolean;
  uploaded_at: string | null;
  upload_link: string | null;
  upload_updated_by: string | null;
};

const UUID_RE = /^[0-9a-f-]{36}$/i;
const UPLOAD_COLS = "id, name, shoot_date, channel, director, is_uploaded, uploaded_at, upload_link, upload_updated_by";

async function requireUploadManager(memberId: string, token: string) {
  if (!UUID_RE.test(memberId)) throw new Error("সদস্য সঠিক নয়");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { assertMemberSession } = await import("./member-session.server");
  assertMemberSession(memberId, token);
  const { data: member, error } = await supabaseAdmin
    .from("members")
    .select("id, name, owner_id, can_manage_uploads")
    .eq("id", memberId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!member) throw new Error("সদস্য পাওয়া যায়নি");
  if (!member.can_manage_uploads) throw new Error("আপনার আপলোড আপডেট করার অনুমতি নেই");
  return { member, supabaseAdmin };
}

export const getUploadShootings = createServerFn({ method: "GET" })
  .inputValidator((d: { memberId: string; token: string }) => ({
    memberId: String(d?.memberId ?? ""),
    token: String(d?.token ?? "").slice(0, 300),
  }))
  .handler(async ({ data }): Promise<UploadShooting[]> => {
    const { member, supabaseAdmin } = await requireUploadManager(data.memberId, data.token);
    const { data: rows, error } = await supabaseAdmin
      .from("shootings")
      .select(UPLOAD_COLS)
      .eq("owner_id", member.owner_id)
      .order("shoot_date", { ascending: false })
      .limit(1000);
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as UploadShooting[];
  });

export const setShootingUploaded = createServerFn({ method: "POST" })
  .inputValidator((d: { memberId: string; token: string; shootingId: string; uploaded: boolean; link?: string | null }) => {
    if (!UUID_RE.test(d?.shootingId ?? "")) throw new Error("শুটিং সঠিক নয়");
    const link = (d.link ?? "").trim().slice(0, 500);
    if (link && !/^https?:\/\//i.test(link)) throw new Error("লিংক https:// দিয়ে শুরু হতে হবে");
    return {
      memberId: String(d.memberId ?? ""),
      token: String(d.token ?? "").slice(0, 300),
      shootingId: d.shootingId,
      uploaded: !!d.uploaded,
      link: link || null,
    };
  })
  .handler(async ({ data }): Promise<UploadShooting> => {
    const { member, supabaseAdmin } = await requireUploadManager(data.memberId, data.token);
    const { data: row, error } = await supabaseAdmin
      .from("shootings")
      .update({
        is_uploaded: data.uploaded,
        uploaded_at: data.uploaded ? new Date().toISOString() : null,
        upload_link: data.uploaded ? data.link : null,
        upload_updated_by: member.name,
      })
      .eq("id", data.shootingId)
      .eq("owner_id", member.owner_id)
      .select(UPLOAD_COLS)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("শুটিং পাওয়া যায়নি");
    return row as unknown as UploadShooting;
  });

/** আপলোড ম্যানেজার শুটিংয়ের নাম বদলাতে পারে (নাটকের আসল নাম আপলোডের সময় ঠিক করা) */
export const renameUploadShooting = createServerFn({ method: "POST" })
  .inputValidator((d: { memberId: string; token: string; shootingId: string; name: string }) => {
    if (!UUID_RE.test(d?.shootingId ?? "")) throw new Error("শুটিং সঠিক নয়");
    const name = String(d.name ?? "").replace(/\s+/g, " ").trim();
    if (!name) throw new Error("নাম দিন");
    if (name.length > 150) throw new Error("নাম অনেক বড়");
    return {
      memberId: String(d.memberId ?? ""),
      token: String(d.token ?? "").slice(0, 300),
      shootingId: d.shootingId,
      name,
    };
  })
  .handler(async ({ data }): Promise<UploadShooting> => {
    const { member, supabaseAdmin } = await requireUploadManager(data.memberId, data.token);
    const { data: row, error } = await supabaseAdmin
      .from("shootings")
      .update({ name: data.name })
      .eq("id", data.shootingId)
      .eq("owner_id", member.owner_id)
      .select(UPLOAD_COLS)
      .maybeSingle();
    if (error) {
      if (error.code === "23505") throw new Error("একই তারিখে এই নামে আরেকটা শুটিং আছে");
      throw new Error(error.message);
    }
    if (!row) throw new Error("শুটিং পাওয়া যায়নি");
    return row as unknown as UploadShooting;
  });
