import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Plus, Check, Clapperboard, CalendarDays, Clapperboard as Slate, Tv, MapPin, StickyNote, User,
  History, AlertTriangle, Sparkles, Loader2, Repeat,
} from "lucide-react";
import { toast } from "sonner";
import { toBn } from "@/lib/format";
import { notifyClientShootingSms } from "@/lib/payment-sms";
import { ChannelField, DirectorField, LocationField, ensureChannel, ensureDirector, useChannels } from "@/lib/brand";

const BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const BN_WEEKDAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];

/** লোকাল টাইমজোনে YYYY-MM-DD (toISOString UTC দেয়, ভোর ৬টার আগে আগের দিন হয়ে যেত) */
function localIso(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function addDays(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return localIso(d);
}
function bnLongDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(y, m - 1, d);
  return `${BN_WEEKDAYS[dt.getDay()]}, ${toBn(d)} ${BN_MONTHS[m - 1]} ${toBn(y)}`;
}

type RecentShooting = { name: string; director: string | null; channel: string | null; location: string | null; shoot_date: string };

/**
 * নতুন শুটিং তৈরির ডায়ালগ — শুটিং পেজ ও হাজিরা পেজ দুই জায়গাতেই ব্যবহৃত।
 */
export function AddShootingDialog({
  trigger,
  defaultDate,
  onCreated,
}: {
  trigger?: React.ReactNode;
  defaultDate?: string;
  onCreated?: (shooting: { name: string; date: string }) => void;
} = {}) {
  const qc = useQueryClient();
  const { data: channels = [] } = useChannels();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [date, setDate] = useState(() => defaultDate ?? localIso());
  const [director, setDirector] = useState("");
  const [channel, setChannel] = useState("");
  const [contractAmount, setContractAmount] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [keepOpen, setKeepOpen] = useState(false);
  const [autoFilledFrom, setAutoFilledFrom] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  // ডায়ালগ খোলার সময় বাইরের তারিখটি (যেমন হাজিরা পেজের তারিখ) বসিয়ে দেই
  useEffect(() => {
    if (open && defaultDate) setDate(defaultDate);
  }, [open, defaultDate]);

  // সাম্প্রতিক শুটিং — দ্রুত পূরণ ও নাম মিলিয়ে অটো-ফিলের জন্য
  const { data: recent = [] } = useQuery({
    queryKey: ["add-shooting-recent"],
    enabled: open,
    staleTime: 1000 * 60 * 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shootings")
        .select("name, director, channel, location, shoot_date")
        .order("shoot_date", { ascending: false })
        .limit(60);
      if (error) throw error;
      const seen = new Set<string>();
      return ((data ?? []) as RecentShooting[]).filter((s) => {
        const k = s.name.trim().toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    },
  });

  // বাছাই করা তারিখে আগে থেকে থাকা শুটিং — একই দিনে কাজের চাপ / ডুপ্লিকেট সতর্কতা
  const { data: sameDay = [] } = useQuery({
    queryKey: ["add-shooting-same-day", date],
    enabled: open && !!date,
    queryFn: async () => {
      const { data, error } = await supabase.from("shootings").select("id, name, channel").eq("shoot_date", date);
      if (error) throw error;
      return (data ?? []) as { id: string; name: string; channel: string | null }[];
    },
  });

  const trimmedName = name.trim();
  const duplicate = trimmedName.length > 0 && sameDay.some((s) => s.name.trim().toLowerCase() === trimmedName.toLowerCase());

  // টাইপ করা নামের সাথে মিলে যাওয়া আগের শুটিং (সিরিয়াল/ধারাবাহিক নাটকের জন্য)
  const nameSuggestions = useMemo(() => {
    const q = trimmedName.toLowerCase();
    if (q.length < 2) return [];
    return recent.filter((r) => r.name.toLowerCase().includes(q) && r.name.toLowerCase() !== q).slice(0, 4);
  }, [recent, trimmedName]);

  const applyFrom = (r: RecentShooting, withName = true) => {
    if (withName) setName(r.name);
    setDirector(r.director ?? "");
    setChannel(r.channel ?? "");
    setLocation(r.location ?? "");
    setAutoFilledFrom(r.name);
  };

  // নাম হুবহু মিলে গেলে এবং বাকি ঘর খালি থাকলে আগের তথ্য অটো বসাই
  useEffect(() => {
    if (!trimmedName || director || channel || location) return;
    const match = recent.find((r) => r.name.trim().toLowerCase() === trimmedName.toLowerCase());
    if (match && (match.director || match.channel || match.location)) applyFrom(match, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmedName, recent]);

  const selectedChannel = channels.find((c) => c.name === channel.trim());
  const isExternalChannel = channel.trim().length > 0 && !selectedChannel?.is_own && !selectedChannel?.is_shared;
  const channelKind: null | { label: string; cls: string } = !channel.trim()
    ? null
    : selectedChannel?.is_own
    ? { label: "নিজস্ব চ্যানেল", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" }
    : selectedChannel?.is_shared
    ? { label: "শেয়ার চ্যানেল", cls: "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300" }
    : selectedChannel
    ? { label: "ক্লায়েন্ট চ্যানেল", cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" }
    : { label: "নতুন ক্লায়েন্ট চ্যানেল", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" };

  const resetAll = () => {
    setName(""); setDirector(""); setChannel(""); setContractAmount(""); setLocation(""); setNote("");
    setAutoFilledFrom(null);
  };

  const create = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("লগইন প্রয়োজন");
      if (!trimmedName) throw new Error("নাম দিন");
      if (!date) throw new Error("তারিখ দিন");
      if (duplicate) throw new Error("একই তারিখে এই নামে শুটিং আছে");
      const chan = await ensureChannel(channel);
      const dir = await ensureDirector(director);
      const { data: row, error } = await supabase.from("shootings").insert({
        owner_id: u.user.id,
        name: trimmedName,
        shoot_date: date,
        director: dir,
        channel: chan,
        location: location.trim() || null,
        note: note.trim() || null,
        contract_amount: isExternalChannel && contractAmount ? Number(contractAmount) : null,
      }).select("id").single();
      if (error) {
        if (error.code === "23505") throw new Error("একই তারিখে এই নামে শুটিং আছে");
        throw error;
      }
      return { id: row.id, name: trimmedName, date, isClient: isExternalChannel };
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["shootings-on", created.date] });
      qc.invalidateQueries({ queryKey: ["shootings"] });
      qc.invalidateQueries({ queryKey: ["channels"] });
      qc.invalidateQueries({ queryKey: ["directors"] });
      qc.invalidateQueries({ queryKey: ["shooting-locations"] });
      qc.invalidateQueries({ queryKey: ["client-channel-summary"] });
      qc.invalidateQueries({ queryKey: ["calendar-shootings"] });
      qc.invalidateQueries({ queryKey: ["calendar-next-shooting"] });
      qc.invalidateQueries({ queryKey: ["add-shooting-same-day"] });
      qc.invalidateQueries({ queryKey: ["add-shooting-recent"] });
      toast.success(`“${created.name}” শুটিং যোগ হয়েছে`, { description: bnLongDate(created.date) });
      if (created.isClient) notifyClientShootingSms(created.id);
      if (keepOpen) {
        // একই দলের পরের শুটিং দ্রুত যোগ করার জন্য পরিচালক/চ্যানেল/লোকেশন রেখে দেই
        setName(""); setNote(""); setContractAmount(""); setAutoFilledFrom(null);
        setTimeout(() => nameRef.current?.focus(), 50);
      } else {
        setOpen(false);
        resetAll();
      }
      onCreated?.(created);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canSave = !!trimmedName && !!date && !duplicate && !create.isPending;
  const submit = () => canSave && create.mutate();

  const quickDates: [string, string][] = [
    ["আজ", addDays(0)],
    ["আগামীকাল", addDays(1)],
    ["পরশু", addDays(2)],
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button size="sm"><Plus className="mr-1 h-4 w-4" /> যোগ করুন</Button>}
      </DialogTrigger>
      <DialogContent
        className={dialogClass}
        // বাইরে ক্লিক করলে যেন ফর্ম বন্ধ না হয় (টাইপ করা তথ্য হারাবে না) — শুধু ✕ বাটনে বন্ধ হবে
        onInteractOutside={(e) => e.preventDefault()}
        onOpenAutoFocus={(e) => { e.preventDefault(); setTimeout(() => nameRef.current?.focus(), 30); }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
        }}
      >
        {/* Header */}
        <DialogHeader className="relative shrink-0 space-y-0 overflow-hidden border-b border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-teal-50 px-5 pb-4 pt-5 text-left dark:border-white/10 dark:from-emerald-950/50 dark:via-zinc-900 dark:to-teal-950/40 sm:px-6">
          <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-400/20 blur-2xl" />
          {/* মোবাইলে বটম-শিট হ্যান্ডেল */}
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-emerald-900/15 sm:hidden dark:bg-white/20" />
          <div className="relative flex items-center gap-3 pr-8">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/30">
              <Clapperboard className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-lg font-black tracking-tight text-emerald-950 dark:text-emerald-50">নতুন শুটিং</DialogTitle>
              <DialogDescription className="truncate text-xs font-medium text-emerald-800/70 dark:text-emerald-200/70">
                {date ? bnLongDate(date) : "তারিখ বাছুন"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {/* দ্রুত পূরণ */}
          {recent.length > 0 && !trimmedName && (
            <div>
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                <History className="h-3.5 w-3.5" /> সাম্প্রতিক থেকে দ্রুত পূরণ
              </div>
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                {recent.slice(0, 8).map((r) => (
                  <button
                    key={r.name}
                    type="button"
                    onClick={() => applyFrom(r)}
                    className="shrink-0 rounded-xl border border-emerald-200/80 bg-white px-2.5 py-1.5 text-left shadow-2xs transition hover:border-emerald-400 hover:bg-emerald-50 active:scale-95 dark:border-white/10 dark:bg-white/5"
                  >
                    <div className="max-w-[140px] truncate text-xs font-bold text-emerald-950 dark:text-emerald-50">{r.name}</div>
                    <div className="max-w-[140px] truncate text-[10px] text-slate-500">{[r.channel, r.director].filter(Boolean).join(" · ") || "—"}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <Field icon={<Slate className="h-3.5 w-3.5" />} label={<>শুটিংয়ের নাম <span className="text-red-500">*</span></>}>
            <Input
              ref={nameRef}
              className={`${inputClass} ${duplicate ? "!border-red-400 focus-visible:!ring-red-400/25" : ""}`}
              value={name}
              onChange={(e) => { setName(e.target.value); setAutoFilledFrom(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
              placeholder="যেমন: নাটকের নাম"
              autoComplete="off"
            />
            {nameSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {nameSuggestions.map((r) => (
                  <button
                    key={r.name}
                    type="button"
                    onClick={() => applyFrom(r)}
                    className="inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900"
                  >
                    <Repeat className="h-3 w-3 shrink-0" /> <span className="truncate">{r.name}</span>
                  </button>
                ))}
              </div>
            )}
            {autoFilledFrom && (
              <p className="flex items-center gap-1 pl-1 pt-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <Sparkles className="h-3 w-3" /> “{autoFilledFrom}” থেকে পরিচালক, চ্যানেল ও লোকেশন বসানো হয়েছে
              </p>
            )}
            {duplicate && (
              <p className="flex items-center gap-1 pl-1 pt-0.5 text-[11px] font-semibold text-red-600">
                <AlertTriangle className="h-3 w-3" /> এই তারিখে একই নামে শুটিং আগে থেকেই আছে
              </p>
            )}
          </Field>

          <Field icon={<CalendarDays className="h-3.5 w-3.5" />} label="তারিখ">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input type="date" className={`${inputClass} sm:flex-1`} value={date} onChange={(e) => setDate(e.target.value)} />
              <div className="flex gap-1.5">
                {quickDates.map(([label, iso]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setDate(iso)}
                    className={`h-9 flex-1 rounded-xl px-3 text-xs font-bold transition active:scale-95 sm:flex-none ${
                      date === iso
                        ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30"
                        : "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100 dark:bg-white/5 dark:text-emerald-200 dark:ring-white/10"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {sameDay.length > 0 && (
              <div className="mt-1 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <span className="font-bold">এই দিনে আরও {toBn(sameDay.length)}টি শুটিং আছে:</span>{" "}
                {sameDay.map((s) => s.name).join(", ")}
              </div>
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field icon={<User className="h-3.5 w-3.5" />} label="পরিচালক">
              <DirectorField value={director} onChange={setDirector} className={inputClass} />
            </Field>
            <Field
              icon={<Tv className="h-3.5 w-3.5" />}
              label={
                <span className="flex items-center gap-1.5">
                  চ্যানেল
                  {channelKind && <span className={`rounded-full px-1.5 py-px text-[9.5px] font-bold ${channelKind.cls}`}>{channelKind.label}</span>}
                </span>
              }
            >
              <ChannelField value={channel} onChange={setChannel} className={inputClass} />
            </Field>
          </div>

          {isExternalChannel && (
            <div className="rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50 to-white p-3 dark:border-rose-900/40 dark:from-rose-950/30 dark:to-transparent">
              <Label className="mb-1.5 flex items-center gap-1 text-xs font-bold text-rose-800 dark:text-rose-200">
                চুক্তি মূল্য <span className="font-normal text-rose-700/60 dark:text-rose-300/60">— এই ক্লায়েন্ট শুটিং থেকে প্রাপ্য</span>
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base font-bold text-rose-600">৳</span>
                <Input
                  type="text"
                  inputMode="decimal"
                  className={`${inputClass} pl-9 !border-rose-200 focus-visible:!border-rose-400 focus-visible:!ring-rose-400/20`}
                  value={contractAmount}
                  onChange={(e) => setContractAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                  placeholder="যেমন: 20000"
                />
              </div>
              {Number(contractAmount) > 0 && (
                <p className="mt-1 pl-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  ৳ {toBn(Number(contractAmount).toLocaleString("en-IN"))}
                </p>
              )}
            </div>
          )}

          <Field icon={<MapPin className="h-3.5 w-3.5" />} label="স্থান">
            <LocationField value={location} onChange={setLocation} className={inputClass} />
          </Field>

          <Field icon={<StickyNote className="h-3.5 w-3.5" />} label="নোট">
            <Textarea rows={2} className={`${inputClass} h-auto min-h-[72px] resize-none py-3`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="অতিরিক্ত তথ্য লিখুন..." />
          </Field>
        </div>

        {/* Sticky footer */}
        <div className="shrink-0 space-y-2.5 border-t border-emerald-100 bg-white/90 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur dark:border-white/10 dark:bg-zinc-900/90 sm:px-6">
          <label className="flex cursor-pointer select-none items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <Repeat className="h-3.5 w-3.5 text-emerald-600" /> সেভের পর আরেকটি যোগ করব
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={keepOpen}
              onClick={() => setKeepOpen((v) => !v)}
              className={`relative h-5 w-9 rounded-full transition ${keepOpen ? "bg-emerald-600" : "bg-slate-300 dark:bg-zinc-700"}`}
            >
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${keepOpen ? "left-[18px]" : "left-0.5"}`} />
            </button>
          </label>
          <Button
            onClick={submit}
            disabled={!canSave}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-base font-bold text-white shadow-[0_10px_24px_-6px_rgba(5,150,105,0.5)] transition hover:from-emerald-700 hover:to-teal-700 active:scale-[0.98] disabled:from-emerald-400/70 disabled:to-teal-400/70 disabled:shadow-none"
          >
            {create.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
            <span>{create.isPending ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}</span>
          </Button>
          <p className="hidden text-center text-[10.5px] text-slate-400 sm:block">Ctrl + Enter চাপলেও সেভ হবে</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// মোবাইলে নিচ থেকে ওঠা বটম-শিট, বড় স্ক্রিনে মাঝখানে কার্ড
const dialogClass =
  "flex max-h-[92dvh] flex-col gap-0 overflow-hidden border border-white/50 bg-white/95 p-0 shadow-[0_24px_60px_-12px_rgba(5,150,105,0.35)] backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/95 " +
  "max-sm:top-auto max-sm:bottom-0 max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-t-[28px] max-sm:rounded-b-none max-sm:data-[state=open]:slide-in-from-bottom-1/2 " +
  "sm:max-w-xl sm:rounded-[28px]";

const inputClass =
  "h-11 rounded-xl border-emerald-100 bg-emerald-50/30 px-4 text-sm text-emerald-950 shadow-2xs placeholder:text-slate-400 placeholder:text-[13px] focus-visible:border-emerald-500/60 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-emerald-50 dark:placeholder:text-emerald-100/30";

function Field({ label, icon, children }: { label: React.ReactNode; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="ml-1 flex items-center gap-1.5 text-xs font-bold text-emerald-900/80 dark:text-emerald-200/80">
        {icon && <span className="text-emerald-600 dark:text-emerald-400">{icon}</span>}
        {label}
      </Label>
      {children}
    </div>
  );
}
