import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MemberAvatar } from "@/components/member-avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { bnDate, toBn } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Hourglass,
  Search,
  Undo2,
  UploadCloud,
  UserCog,
  X,
} from "lucide-react";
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
/** pending = শুটিং হয়ে গেছে কিন্তু আপলোড হয়নি, upcoming = শুটিং এখনো হয়নি */
type Status = "pending" | "uploaded" | "upcoming";
type Filter = Status | "all";

const MIGRATION_FILE = "supabase/migrations/20261216150000_shooting_upload_status.sql";
const BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const BN_MONTHS_SHORT = ["জানু", "ফেব্রু", "মার্চ", "এপ্রি", "মে", "জুন", "জুলা", "আগ", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];

const STATUS_UI: Record<Status, { label: string; pill: string; strip: string; dateBox: string; icon: typeof Hourglass }> = {
  pending: {
    label: "আপলোড হয়নি",
    pill: "bg-amber-100 text-amber-800 ring-1 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-800",
    strip: "border-l-amber-400",
    dateBox: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200",
    icon: Hourglass,
  },
  uploaded: {
    label: "আপলোড হয়েছে",
    pill: "bg-emerald-600 text-white ring-1 ring-emerald-600",
    strip: "border-l-emerald-500",
    dateBox: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200",
    icon: CheckCircle2,
  },
  upcoming: {
    label: "শুটিং হবে",
    pill: "bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
    strip: "border-l-slate-300 dark:border-l-slate-600",
    dateBox: "bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300",
    icon: CalendarClock,
  },
};

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function UploadsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("pending");
  const [search, setSearch] = useState("");
  const [channel, setChannel] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkIds, setBulkIds] = useState<string[] | null>(null);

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

  /** এক বা একাধিক শুটিং একসাথে আপলোড/বাকি করা */
  const setUploaded = useMutation({
    mutationFn: async ({ ids, value }: { ids: string[]; value: boolean }) => {
      const patch = value
        ? { is_uploaded: true, uploaded_at: new Date().toISOString(), upload_updated_by: "অ্যাডমিন" }
        : { is_uploaded: false, uploaded_at: null, upload_link: null, upload_updated_by: "অ্যাডমিন" };
      for (let i = 0; i < ids.length; i += 200) {
        const { error } = await supabase.from("shootings").update(patch).in("id", ids.slice(i, i + 200));
        if (error) throw error;
      }
      return ids.length;
    },
    onMutate: async ({ ids, value }) => {
      await qc.cancelQueries({ queryKey: ["upload-status-shootings"] });
      const prev = qc.getQueryData<ShootRow[]>(["upload-status-shootings"]);
      const set = new Set(ids);
      const now = new Date().toISOString();
      qc.setQueryData<ShootRow[]>(["upload-status-shootings"], (old) =>
        (old ?? []).map((r) =>
          set.has(r.id)
            ? { ...r, is_uploaded: value, uploaded_at: value ? now : null, upload_link: value ? r.upload_link : null, upload_updated_by: "অ্যাডমিন" }
            : r,
        ),
      );
      return { prev };
    },
    onError: (e: Error, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["upload-status-shootings"], ctx.prev);
      toast.error(e.message);
    },
    onSuccess: (n, { value }) => {
      toast.success(
        value
          ? n > 1 ? `${toBn(n)}টি নাটক আপলোড হয়েছে হিসেবে চিহ্নিত` : "আপলোড হয়েছে হিসেবে চিহ্নিত"
          : "আবার বাকি তালিকায়",
      );
      setSelected(new Set());
      setBulkIds(null);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["upload-status-shootings"] }),
  });

  const today = todayIso();
  const statusOf = (r: ShootRow): Status =>
    r.is_uploaded ? "uploaded" : r.shoot_date.slice(0, 10) > today ? "upcoming" : "pending";

  const channels = useMemo(
    () => Array.from(new Set(rows.map((r) => r.channel).filter(Boolean) as string[])).sort(),
    [rows],
  );
  const scoped = channel === "all" ? rows : rows.filter((r) => r.channel === channel);
  const counts = useMemo(() => {
    const c = { pending: 0, uploaded: 0, upcoming: 0 };
    scoped.forEach((r) => c[statusOf(r)]++);
    return c;
  }, [scoped, today]);
  const done = counts.uploaded + counts.pending; // যেগুলোর শুটিং হয়ে গেছে
  const pct = done ? Math.round((counts.uploaded / done) * 100) : 0;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped.filter((r) => {
      if (filter !== "all" && statusOf(r) !== filter) return false;
      if (!q) return true;
      return [r.name, r.channel, r.director].some((v) => (v ?? "").toLowerCase().includes(q));
    });
  }, [scoped, filter, search, today]);

  // মাস অনুযায়ী ভাগ
  const groups = useMemo(() => {
    const map = new Map<string, ShootRow[]>();
    filtered.forEach((r) => {
      const k = r.shoot_date.slice(0, 7);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(r);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const markable = filtered.filter((r) => !r.is_uploaded);
  const pendingVisible = filtered.filter((r) => statusOf(r) === "pending");
  const toggleSel = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const selectedIds = Array.from(selected).filter((id) => markable.some((r) => r.id === id));

  const missingColumn = [shootQ.error, memberQ.error].some(
    (e) => e && /is_uploaded|can_manage_uploads|upload_/.test((e as Error).message),
  );

  return (
    <div className="space-y-4 pb-20">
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
            <div className="mb-2 flex flex-wrap items-center gap-x-2 text-sm font-bold">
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

          {/* অগ্রগতি */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-700 p-4 text-white shadow-lg shadow-sky-600/20 sm:p-5">
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
            <div className="relative flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white/75">আপলোড সম্পন্ন</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-black tabular-nums">{toBn(pct)}%</span>
                  <span className="text-sm text-white/80">
                    {toBn(counts.uploaded)} / {toBn(done)} টি নাটক
                  </span>
                </div>
              </div>
              {counts.pending > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkIds(scoped.filter((r) => statusOf(r) === "pending").map((r) => r.id))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-sky-700 shadow-md transition hover:bg-sky-50 active:scale-95"
                >
                  <CheckCheck className="h-4 w-4" />
                  সব বাকি ({toBn(counts.pending)}) আপলোড চিহ্নিত করুন
                </button>
              )}
            </div>
            <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-lime-300 transition-all duration-700" style={{ width: `${pct}%` }} />
            </div>
            <div className="relative mt-3 grid grid-cols-3 gap-2">
              {([
                ["pending", "আপলোড হয়নি", counts.pending, "bg-amber-300"],
                ["uploaded", "আপলোড হয়েছে", counts.uploaded, "bg-emerald-300"],
                ["upcoming", "শুটিং হবে", counts.upcoming, "bg-white/60"],
              ] as const).map(([k, l, n, dot]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={cn(
                    "rounded-2xl px-3 py-2 text-left transition",
                    filter === k ? "bg-white/25 ring-1 ring-white/60" : "bg-white/10 hover:bg-white/15",
                  )}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/85">
                    <span className={cn("h-2 w-2 rounded-full", dot)} /> {l}
                  </div>
                  <div className="text-xl font-black tabular-nums">{toBn(n)}</div>
                </button>
              ))}
            </div>
          </div>

          {/* ফিল্টার */}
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
            <div className="grid grid-cols-4 gap-0.5 rounded-xl bg-muted p-0.5 sm:w-96">
              {([["pending", "বাকি"], ["uploaded", "আপলোড"], ["upcoming", "শুটিং হবে"], ["all", "সব"]] as const).map(([k, l]) => (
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

          {/* তালিকার উপরে — সব নির্বাচন */}
          {markable.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-muted-foreground">
                <Tick
                  checked={selectedIds.length > 0 && selectedIds.length === markable.length}
                  onClick={() =>
                    setSelected(selectedIds.length === markable.length ? new Set() : new Set(markable.map((r) => r.id)))
                  }
                />
                সব নির্বাচন ({toBn(markable.length)})
              </label>
              {pendingVisible.length > 0 && (search || channel !== "all") && (
                <button
                  type="button"
                  onClick={() => setBulkIds(pendingVisible.map((r) => r.id))}
                  className="inline-flex items-center gap-1 font-bold text-sky-700 hover:underline dark:text-sky-300"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> এই তালিকার {toBn(pendingVisible.length)}টি আপলোড চিহ্নিত করুন
                </button>
              )}
            </div>
          )}

          {shootQ.isLoading ? (
            <div className="grid place-items-center py-10">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {filter === "pending" ? "সব নাটক আপলোড হয়ে গেছে 🎉" : "কোনো শুটিং পাওয়া যায়নি"}
            </div>
          ) : (
            <div className="space-y-4">
              {groups.map(([ym, items]) => {
                const [y, m] = ym.split("-").map(Number);
                const up = items.filter((r) => r.is_uploaded).length;
                return (
                  <section key={ym}>
                    <div className="mb-1.5 flex items-center justify-between px-1">
                      <h2 className="text-sm font-bold">{BN_MONTHS[m - 1]} {toBn(y)}</h2>
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        {toBn(up)}/{toBn(items.length)} আপলোড
                      </span>
                    </div>
                    <ul className="space-y-1.5">
                      {items.map((s) => {
                        const st = statusOf(s);
                        const ui = STATUS_UI[st];
                        const Icon = ui.icon;
                        const d = Number(s.shoot_date.slice(8, 10));
                        const isSel = selected.has(s.id);
                        return (
                          <li
                            key={s.id}
                            className={cn(
                              "flex items-center gap-2.5 rounded-2xl border border-l-4 bg-card px-2.5 py-2 shadow-2xs transition sm:gap-3 sm:px-3",
                              ui.strip,
                              isSel && "bg-sky-50/70 ring-1 ring-sky-300 dark:bg-sky-950/30",
                              st === "uploaded" && "bg-emerald-50/30 dark:bg-emerald-950/10",
                            )}
                          >
                            {st !== "uploaded" ? (
                              <Tick checked={isSel} onClick={() => toggleSel(s.id)} />
                            ) : (
                              <span className="w-5 shrink-0" />
                            )}
                            <div className={cn("flex w-11 shrink-0 flex-col items-center rounded-xl py-1", ui.dateBox)}>
                              <span className="text-base font-extrabold leading-none">{toBn(d)}</span>
                              <span className="mt-0.5 text-[9.5px] font-semibold">{BN_MONTHS_SHORT[m - 1]}</span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="truncate text-sm font-bold">{s.name}</span>
                                <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold", ui.pill)}>
                                  <Icon className="h-3 w-3" /> {ui.label}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                                {s.channel && <span className="font-medium text-sky-700 dark:text-sky-300">{s.channel}</span>}
                                {s.director && <span>পরিচালক: {s.director}</span>}
                                {st === "uploaded" && (
                                  <span className="text-emerald-700 dark:text-emerald-300">
                                    {s.uploaded_at ? bnDate(s.uploaded_at) : ""}
                                    {s.upload_updated_by ? ` · ${s.upload_updated_by}` : ""}
                                  </span>
                                )}
                                {s.upload_link && (
                                  <a href={s.upload_link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-sky-700 hover:underline dark:text-sky-300">
                                    <ExternalLink className="h-3 w-3" /> লিংক
                                  </a>
                                )}
                              </div>
                            </div>
                            {st === "uploaded" ? (
                              <button
                                type="button"
                                disabled={setUploaded.isPending}
                                onClick={() => setUploaded.mutate({ ids: [s.id], value: false })}
                                title="আবার বাকি করুন"
                                className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
                              >
                                <Undo2 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">বাকি করুন</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={setUploaded.isPending}
                                onClick={() => setUploaded.mutate({ ids: [s.id], value: true })}
                                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95"
                              >
                                <Check className="h-3.5 w-3.5" /> <span className="hidden sm:inline">আপলোড হয়েছে</span>
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* নির্বাচিতগুলোর জন্য নিচের বার */}
      {selectedIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 lg:bottom-6">
          <div className="flex items-center gap-2 rounded-2xl bg-slate-900 px-3 py-2 text-white shadow-2xl animate-in slide-in-from-bottom-4 fade-in dark:bg-white dark:text-slate-900">
            <span className="px-1 text-xs font-bold">{toBn(selectedIds.length)}টি নির্বাচিত</span>
            <button
              type="button"
              onClick={() => setUploaded.mutate({ ids: selectedIds, value: true })}
              disabled={setUploaded.isPending}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-600 active:scale-95"
            >
              <CheckCheck className="h-4 w-4" /> আপলোড হয়েছে
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="grid h-7 w-7 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white dark:text-slate-500 dark:hover:bg-slate-100"
              aria-label="নির্বাচন বাতিল"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* এক ক্লিকে সব — নিশ্চিত করা */}
      <Dialog open={!!bulkIds} onOpenChange={(o) => !o && setBulkIds(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">সব আপলোড হয়েছে?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {toBn(bulkIds?.length ?? 0)}টি বাকি নাটক "আপলোড হয়েছে" হিসেবে চিহ্নিত হবে
            {channel !== "all" ? ` (${channel})` : ""}। পরে যেকোনোটা আবার বাকি করা যাবে।
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setBulkIds(null)}>বাতিল</Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={setUploaded.isPending}
              onClick={() => bulkIds && setUploaded.mutate({ ids: bulkIds, value: true })}
            >
              <CheckCheck className="mr-1 h-4 w-4" />
              {setUploaded.isPending ? "সেভ হচ্ছে…" : "হ্যাঁ, সব চিহ্নিত করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Tick({ checked, onClick }: { checked: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onClick}
      className={cn(
        "grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition",
        checked ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 bg-white hover:border-sky-400 dark:border-slate-600 dark:bg-slate-900",
      )}
    >
      {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
    </button>
  );
}
