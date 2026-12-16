import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { MemberAvatar } from "@/components/member-avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { bnDate, toBn } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AlertTriangle, CheckCircle2, Clock3, ExternalLink, Search, UploadCloud, UserCog, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/uploads")({
  head: () => ({ meta: [{ title: "নাটক আপলোড · Kuakata Multimedia Finance" }] }),
  component: UploadsPage,
});

type ShootRow = {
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
type MemberRow = { id: string; name: string; role: string | null; photo_url: string | null; can_manage_uploads: boolean };
type Filter = "pending" | "uploaded" | "all";

const MIGRATION_FILE = "supabase/migrations/20261216150000_shooting_upload_status.sql";

function UploadsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("pending");
  const [search, setSearch] = useState("");
  const [channel, setChannel] = useState("all");

  const shootQ = useQuery({
    queryKey: ["upload-status-shootings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shootings")
        .select("id, name, shoot_date, channel, director, is_uploaded, uploaded_at, upload_link, upload_updated_by")
        .order("shoot_date", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as ShootRow[];
    },
    retry: false,
  });
  const rows = shootQ.data ?? [];

  const memberQ = useQuery({
    queryKey: ["upload-managers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("members")
        .select("id, name, role, photo_url, can_manage_uploads")
        .order("name");
      if (error) throw error;
      return (data ?? []) as MemberRow[];
    },
    retry: false,
  });
  const members = memberQ.data ?? [];
  const managers = members.filter((m) => m.can_manage_uploads);

  const setRole = useMutation({
    mutationFn: async ({ id, value }: { id: string; value: boolean }) => {
      const { error } = await supabase.from("members").update({ can_manage_uploads: value }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, { id, value }) => {
      const name = members.find((m) => m.id === id)?.name ?? "সদস্য";
      toast.success(value ? `${name} এখন আপলোড ম্যানেজার` : `${name} এর আপলোড দায়িত্ব সরানো হয়েছে`);
      qc.invalidateQueries({ queryKey: ["upload-managers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setUploaded = useMutation({
    mutationFn: async ({ id, value }: { id: string; value: boolean }) => {
      const patch = {
        is_uploaded: value,
        uploaded_at: value ? new Date().toISOString() : null,
        upload_link: value ? undefined : null,
        upload_updated_by: "অ্যাডমিন",
      };
      const { error } = await supabase.from("shootings").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, { value }) => {
      toast.success(value ? "আপলোড হয়েছে হিসেবে চিহ্নিত" : "আবার বাকি তালিকায়");
      qc.invalidateQueries({ queryKey: ["upload-status-shootings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const channels = useMemo(
    () => Array.from(new Set(rows.map((r) => r.channel).filter(Boolean) as string[])).sort(),
    [rows],
  );
  const scoped = channel === "all" ? rows : rows.filter((r) => r.channel === channel);
  const uploadedCount = scoped.filter((r) => r.is_uploaded).length;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped.filter((r) => {
      if (filter === "pending" && r.is_uploaded) return false;
      if (filter === "uploaded" && !r.is_uploaded) return false;
      if (!q) return true;
      return [r.name, r.channel, r.director].some((v) => (v ?? "").toLowerCase().includes(q));
    });
  }, [scoped, filter, search]);

  const missingColumn =
    [shootQ.error, memberQ.error].some((e) => e && /is_uploaded|can_manage_uploads|upload_/.test((e as Error).message));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-md shadow-sky-500/25">
          <UploadCloud className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">নাটক আপলোড</h1>
          <p className="text-sm text-muted-foreground">কোন শুটিংয়ের নাটক আপলোড হয়েছে, কোনটা বাকি</p>
        </div>
      </div>

      {missingColumn ? (
        <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <div className="font-semibold">ডাটাবেস আপডেট দরকার</div>
            <p className="mt-1 text-xs">
              Supabase SQL Editor-এ <code className="rounded bg-amber-100 px-1 dark:bg-amber-900">{MIGRATION_FILE}</code> ফাইলের SQL চালান, তারপর পেজ রিফ্রেশ করুন।
            </p>
          </div>
        </div>
      ) : shootQ.error ? (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">{(shootQ.error as Error).message}</div>
      ) : (
        <>
          {/* আপলোড ম্যানেজার — কাকে দায়িত্ব দেওয়া হয়েছে */}
          <div className="rounded-2xl border bg-card p-3">
            <div className="mb-2 flex items-center gap-2 text-sm font-bold">
              <UserCog className="h-4 w-4 text-sky-600" /> আপলোড ম্যানেজার
              <span className="text-[11px] font-normal text-muted-foreground">— নিজের ড্যাশবোর্ড থেকে আপলোড আপডেট করতে পারবে</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {managers.map((m) => (
                <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 py-0.5 pl-0.5 pr-1 text-xs font-semibold text-sky-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                  <MemberAvatar name={m.name} photoUrl={m.photo_url} className="h-6 w-6" />
                  {m.name}
                  <button
                    type="button"
                    onClick={() => setRole.mutate({ id: m.id, value: false })}
                    className="grid h-5 w-5 place-items-center rounded-full hover:bg-sky-200/70 dark:hover:bg-sky-900"
                    aria-label={`${m.name} কে সরান`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {managers.length === 0 && <span className="text-xs text-muted-foreground">এখনো কাউকে দায়িত্ব দেওয়া হয়নি</span>}
              <Select value="" onValueChange={(id) => setRole.mutate({ id, value: true })}>
                <SelectTrigger className="h-8 w-auto gap-1 rounded-full border-dashed text-xs">
                  <SelectValue placeholder="+ সদস্য যোগ করুন" />
                </SelectTrigger>
                <SelectContent>
                  {members.filter((m) => !m.can_manage_uploads).map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}{m.role ? ` · ${m.role}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <StatTile label="বাকি" value={toBn(scoped.length - uploadedCount)} tone="amber" />
            <StatTile label="আপলোড হয়েছে" value={toBn(uploadedCount)} tone="emerald" />
            <StatTile label="মোট শুটিং" value={toBn(scoped.length)} />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="শুটিং, চ্যানেল বা পরিচালক খুঁজুন…"
                className="pl-9"
              />
            </div>
            <Select value={channel} onValueChange={setChannel}>
              <SelectTrigger className="sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">সব চ্যানেল</SelectItem>
                {channels.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="grid grid-cols-3 gap-0.5 rounded-xl bg-muted p-0.5 sm:w-72">
              {([["pending", "বাকি"], ["uploaded", "আপলোড"], ["all", "সব"]] as const).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={cn(
                    "rounded-[10px] px-2 py-1.5 text-xs font-semibold transition",
                    filter === k ? "bg-sky-600 text-white shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          {shootQ.isLoading ? (
            <div className="grid place-items-center py-10">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              {filter === "pending" ? "সব নাটক আপলোড হয়ে গেছে 🎉" : "কোনো শুটিং পাওয়া যায়নি"}
            </div>
          ) : (
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {filtered.map((s) => {
                const upcoming = s.shoot_date.slice(0, 10) > today;
                return (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span
                      className={cn(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                        s.is_uploaded
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
                      )}
                    >
                      {s.is_uploaded ? <CheckCircle2 className="h-4.5 w-4.5" /> : <Clock3 className="h-4.5 w-4.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{s.name}</div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                        <span>{bnDate(s.shoot_date)}</span>
                        {s.channel && <span className="font-medium text-sky-700 dark:text-sky-300">{s.channel}</span>}
                        {s.director && <span>পরিচালক: {s.director}</span>}
                        {upcoming && <span className="font-semibold text-amber-600">শুটিং হবে</span>}
                        {s.is_uploaded && (
                          <span className="text-emerald-700 dark:text-emerald-300">
                            আপলোড{s.uploaded_at ? ` ${bnDate(s.uploaded_at)}` : ""}
                            {s.upload_updated_by ? ` · ${s.upload_updated_by}` : ""}
                          </span>
                        )}
                        {s.is_uploaded && s.upload_link && (
                          <a href={s.upload_link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-sky-700 hover:underline dark:text-sky-300">
                            <ExternalLink className="h-3 w-3" /> লিংক
                          </a>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={setUploaded.isPending}
                      onClick={() => setUploaded.mutate({ id: s.id, value: !s.is_uploaded })}
                      className={cn(
                        "shrink-0 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition active:scale-95",
                        s.is_uploaded
                          ? "border-border text-muted-foreground hover:text-foreground"
                          : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
                      )}
                    >
                      {s.is_uploaded ? "বাকি করুন" : "আপলোড হয়েছে"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function StatTile({ label, value, tone }: { label: string; value: string; tone?: "emerald" | "amber" }) {
  return (
    <div className="rounded-2xl border bg-card px-3 py-2.5 text-center">
      <div
        className={cn(
          "text-xl font-bold tabular-nums",
          tone === "emerald" && "text-emerald-600 dark:text-emerald-400",
          tone === "amber" && "text-amber-600 dark:text-amber-400",
        )}
      >
        {value}
      </div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}
