import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock3, ExternalLink, Pencil, Search, Undo2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { bnDate, toBn } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getUploadShootings, renameUploadShooting, setShootingUploaded, type UploadShooting } from "@/lib/upload-manager.functions";

const BN_MONTHS_SHORT = ["জানু", "ফেব্রু", "মার্চ", "এপ্রি", "মে", "জুন", "জুলা", "আগ", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];
type Filter = "pending" | "uploaded" | "all";
const PAGE = 15;

/** সদস্যের ড্যাশবোর্ডে — আপলোড ম্যানেজার সব শুটিং দেখে, নাটক আপলোড হয়েছে কিনা আপডেট করে */
export function UploadManagerSection({ memberId, token }: { memberId: string; token: string }) {
  const qc = useQueryClient();
  const key = ["upload-shootings", memberId];
  const [filter, setFilter] = useState<Filter>("pending");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [marking, setMarking] = useState<UploadShooting | null>(null);
  const [link, setLink] = useState("");
  const [renaming, setRenaming] = useState<UploadShooting | null>(null);
  const [newName, setNewName] = useState("");

  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: key,
    queryFn: () => getUploadShootings({ data: { memberId, token } }),
    retry: false,
  });

  const save = useMutation({
    mutationFn: (v: { shootingId: string; uploaded: boolean; link?: string | null }) =>
      setShootingUploaded({ data: { memberId, token, ...v } }),
    onSuccess: (row) => {
      qc.setQueryData<UploadShooting[]>(key, (old) => (old ?? []).map((r) => (r.id === row.id ? row : r)));
      toast.success(row.is_uploaded ? `"${row.name}" আপলোড হয়েছে হিসেবে চিহ্নিত` : `"${row.name}" আবার বাকি তালিকায়`);
      setMarking(null);
      setLink("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rename = useMutation({
    mutationFn: (v: { shootingId: string; name: string }) => renameUploadShooting({ data: { memberId, token, ...v } }),
    onSuccess: (row) => {
      qc.setQueryData<UploadShooting[]>(key, (old) => (old ?? []).map((r) => (r.id === row.id ? row : r)));
      toast.success(`নাম বদলে "${row.name}" করা হয়েছে`);
      setRenaming(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadedCount = rows.filter((r) => r.is_uploaded).length;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "pending" && r.is_uploaded) return false;
      if (filter === "uploaded" && !r.is_uploaded) return false;
      if (!q) return true;
      return [r.name, r.channel, r.director].some((v) => (v ?? "").toLowerCase().includes(q));
    });
  }, [rows, filter, search]);
  const visible = filtered.slice(0, limit);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <section className="mt-6">
      <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-zinc-100">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
          <UploadCloud className="h-4 w-4" />
        </span>
        নাটক আপলোড ম্যানেজার
      </div>

      {error ? (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">{(error as Error).message}</div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-gradient-to-r from-sky-700 via-blue-600 to-indigo-600 px-3 py-3 text-center text-white shadow-sm">
            <div>
              <div className="text-lg font-extrabold leading-tight tabular-nums">{toBn(rows.length - uploadedCount)}</div>
              <div className="text-[10px] text-white/75">বাকি</div>
            </div>
            <div className="border-x border-white/20">
              <div className="text-lg font-extrabold leading-tight tabular-nums">{toBn(uploadedCount)}</div>
              <div className="text-[10px] text-white/75">আপলোড হয়েছে</div>
            </div>
            <div>
              <div className="text-lg font-extrabold leading-tight tabular-nums">{toBn(rows.length)}</div>
              <div className="text-[10px] text-white/75">মোট শুটিং</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-0.5 rounded-xl bg-muted p-0.5">
            {([["pending", "বাকি"], ["uploaded", "আপলোড হয়েছে"], ["all", "সব"]] as const).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => { setFilter(k); setLimit(PAGE); }}
                className={cn(
                  "rounded-[10px] px-2 py-1.5 text-xs font-semibold transition",
                  filter === k ? "bg-sky-600 text-white shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {l}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }}
              placeholder="শুটিং, চ্যানেল বা পরিচালক খুঁজুন…"
              className="pl-9"
            />
          </div>

          {isLoading ? (
            <div className="grid place-items-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-sky-600 border-t-transparent" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-card p-4 text-center text-xs text-muted-foreground">
              {filter === "pending" ? "কোনো নাটক আপলোডের বাকি নেই 🎉" : "কোনো শুটিং পাওয়া যায়নি"}
            </div>
          ) : (
            <ul className="space-y-2">
              {visible.map((s) => {
                const [y, m, d] = s.shoot_date.slice(0, 10).split("-").map(Number);
                const upcoming = s.shoot_date.slice(0, 10) > today;
                return (
                  <li
                    key={s.id}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl border bg-card p-2.5 shadow-2xs",
                      s.is_uploaded ? "border-emerald-200 dark:border-emerald-900" : "border-slate-200/70 dark:border-zinc-800",
                    )}
                  >
                    <div
                      className={cn(
                        "flex w-12 shrink-0 flex-col items-center justify-center rounded-xl py-1.5",
                        s.is_uploaded
                          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                          : "bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200",
                      )}
                    >
                      <span className="text-lg font-extrabold leading-none">{toBn(d)}</span>
                      <span className="mt-0.5 text-[10px] font-semibold">{BN_MONTHS_SHORT[m - 1]}</span>
                      {y !== new Date().getFullYear() && <span className="text-[9px]">{toBn(y)}</span>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">{s.name}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                        {s.channel && (
                          <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-medium text-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
                            {s.channel}
                          </span>
                        )}
                        {s.director && <span>পরিচালক: {s.director}</span>}
                        {upcoming && <span className="font-semibold text-amber-600">শুটিং হবে</span>}
                        {s.is_uploaded && s.uploaded_at && (
                          <span className="text-emerald-700 dark:text-emerald-300">আপলোড: {bnDate(s.uploaded_at)}</span>
                        )}
                        {s.is_uploaded && s.upload_link && (
                          <a
                            href={s.upload_link}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                          >
                            <ExternalLink className="h-3 w-3" /> লিংক
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {s.is_uploaded ? (
                      <div className="flex flex-col items-end gap-1">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          <CheckCircle2 className="h-3 w-3" /> আপলোড
                        </span>
                        <button
                          type="button"
                          disabled={save.isPending}
                          onClick={() => {
                            if (confirm(`"${s.name}" কে আবার বাকি তালিকায় নেবেন?`)) save.mutate({ shootingId: s.id, uploaded: false });
                          }}
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-muted-foreground hover:text-foreground"
                        >
                          <Undo2 className="h-3 w-3" /> বাতিল
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setMarking(s); setLink(""); }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-700 transition hover:bg-sky-100 active:scale-95 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                      >
                        <Clock3 className="h-3.5 w-3.5" /> আপলোড হয়েছে?
                      </button>
                    )}
                      <button
                        type="button"
                        onClick={() => { setRenaming(s); setNewName(s.name); }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 active:scale-95 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                        aria-label={`${s.name} এর নাম এডিট করুন`}
                      >
                        <Pencil className="h-3 w-3" /> এডিট
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {filtered.length > limit && (
            <button
              type="button"
              onClick={() => setLimit((l) => l + PAGE)}
              className="w-full rounded-2xl border bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 dark:bg-sky-950/30 dark:text-sky-300"
            >
              আরও দেখুন (বাকি {toBn(filtered.length - limit)}টি)
            </button>
          )}
        </div>
      )}

      <Dialog open={!!marking} onOpenChange={(o) => !o && setMarking(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">নাটক আপলোড হয়েছে?</DialogTitle>
          </DialogHeader>
          {marking && (
            <div className="space-y-3">
              <div className="rounded-xl bg-muted/50 px-3 py-2 text-sm">
                <div className="font-semibold">{marking.name}</div>
                <div className="text-[11px] text-muted-foreground">
                  {bnDate(marking.shoot_date)}
                  {marking.channel ? ` · ${marking.channel}` : ""}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold" htmlFor="upload-link">ভিডিও লিংক (ঐচ্ছিক)</label>
                <Input
                  id="upload-link"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://youtube.com/…"
                  inputMode="url"
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setMarking(null)}>বাতিল</Button>
            <Button
              disabled={save.isPending}
              onClick={() => marking && save.mutate({ shootingId: marking.id, uploaded: true, link })}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              <CheckCircle2 className="mr-1 h-4 w-4" />
              {save.isPending ? "সেভ হচ্ছে…" : "হ্যাঁ, আপলোড হয়েছে"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">শুটিংয়ের নাম বদলান</DialogTitle>
          </DialogHeader>
          {renaming && (
            <form
              id="rename-shooting"
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                const name = newName.trim();
                if (!name || name === renaming.name) return setRenaming(null);
                rename.mutate({ shootingId: renaming.id, name });
              }}
            >
              <div className="text-[11px] text-muted-foreground">
                {bnDate(renaming.shoot_date)}
                {renaming.channel ? ` · ${renaming.channel}` : ""}
              </div>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus maxLength={150} placeholder="নতুন নাম" />
            </form>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRenaming(null)}>বাতিল</Button>
            <Button type="submit" form="rename-shooting" disabled={rename.isPending || !newName.trim()}>
              {rename.isPending ? "সেভ হচ্ছে…" : "সেভ করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
