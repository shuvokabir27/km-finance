import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { taka, toBn, bnDate } from "@/lib/format";
import { useChannels } from "@/lib/brand";
import { fetchClientSummary } from "@/lib/client-summary";
import { CalendarDays, ChevronLeft, ChevronRight, Clapperboard, Clock, MapPin, Users, Receipt } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const BN_MONTHS = [
  "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
  "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
];
const BN_WEEKDAYS = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"];

function fmt(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type Shooting = {
  id: string;
  name: string;
  shoot_date: string;
  location: string | null;
  director: string | null;
  channel: string | null;
  contract_amount?: number | null;
};

export function ShootingCalendar() {
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthStart = fmt(new Date(year, month, 1));
  const monthEnd = fmt(new Date(year, month + 1, 0));

  const { data: channels = [] } = useChannels();
  const { data: clientSummary = [] } = useQuery({
    queryKey: ["client-channel-summary"],
    queryFn: fetchClientSummary,
    staleTime: 1000 * 60 * 5,
  });

  const clientChannelSet = useMemo(() => {
    const set = new Set<string>();
    clientSummary.forEach((c) => set.add(c.channel.trim().toLowerCase()));
    channels.forEach((c) => {
      if (c.is_own === false && !c.is_shared) {
        set.add(c.name.trim().toLowerCase());
      }
    });
    return set;
  }, [clientSummary, channels]);

  const isClientShooting = (s: Shooting) => {
    if (s.contract_amount != null && Number(s.contract_amount) > 0) return true;
    if (!s.channel) return false;
    return clientChannelSet.has(s.channel.trim().toLowerCase());
  };

  const { data: shootings = [] } = useQuery({
    queryKey: ["calendar-shootings", monthStart],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shootings")
        .select("id, name, shoot_date, location, director, channel, contract_amount")
        .gte("shoot_date", monthStart)
        .lte("shoot_date", monthEnd);
      if (error) throw error;
      return (data ?? []) as Shooting[];
    },
  });

  // আজ বা তার পরের সবচেয়ে কাছের শুটিং (যেকোনো মাসের)
  const todayStr = fmt(today);
  const { data: nextShooting = null } = useQuery({
    queryKey: ["calendar-next-shooting", todayStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shootings")
        .select("id, name, shoot_date, location, director, channel, contract_amount")
        .gte("shoot_date", todayStr)
        .order("shoot_date", { ascending: true })
        .limit(1);
      if (error) throw error;
      return ((data ?? [])[0] ?? null) as Shooting | null;
    },
    staleTime: 1000 * 60 * 5,
  });

  const byDay = useMemo(() => {
    const m: Record<number, Shooting[]> = {};
    shootings.forEach((s) => {
      const d = Number(s.shoot_date.slice(8, 10));
      (m[d] ||= []).push(s);
    });
    return m;
  }, [shootings]);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();
  const prevMonthDays = new Date(year, month, 0).getDate();
  // null-এর বদলে পাশের মাসের দিন (ফিকে করে দেখানো হবে)
  const cells: { day: number; inMonth: boolean }[] = [
    ...Array.from({ length: firstWeekday }, (_, i) => ({ day: prevMonthDays - firstWeekday + 1 + i, inMonth: false })),
    ...Array.from({ length: daysInMonth }, (_, i) => ({ day: i + 1, inMonth: true })),
  ];
  for (let n = 1; cells.length % 7 !== 0; n++) cells.push({ day: n, inMonth: false });

  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const isPastMonth = year < today.getFullYear() || (year === today.getFullYear() && month < today.getMonth());
  const goToday = () => setCursor(new Date(today.getFullYear(), today.getMonth(), 1));

  // মোবাইলে সোয়াইপ করে মাস বদলানো
  const [touchX, setTouchX] = useState<number | null>(null);
  const onTouchEnd = (x: number) => {
    if (touchX === null) return;
    const dx = x - touchX;
    if (Math.abs(dx) > 50) setCursor(new Date(year, month + (dx < 0 ? 1 : -1), 1));
    setTouchX(null);
  };

  const daysUntil = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.round((new Date(y, m - 1, d).getTime() - t.getTime()) / 86400000);
  };
  const relLabel = (n: number) => (n === 0 ? "আজ" : n === 1 ? "আগামীকাল" : `${toBn(n)} দিন পর`);

  const openNext = () => {
    if (!nextShooting) return;
    const iso = nextShooting.shoot_date.slice(0, 10);
    const [y, m] = iso.split("-").map(Number);
    setCursor(new Date(y, m - 1, 1));
    setFromList(false);
    setSelectedDate(iso);
  };

  const selectedShootings = selectedDate
    ? shootings.filter((s) => s.shoot_date.slice(0, 10) === selectedDate)
    : [];

  // মাসের মোট শুটিং তালিকা (তারিখ অনুযায়ী সাজানো)
  const [fromList, setFromList] = useState(false);
  // দিনের বিস্তারিত থেকে পেছনে যাওয়া: তালিকা থেকে এলে তালিকায়, নাহলে ক্যালেন্ডারে
  const goBack = () => {
    setSelectedDate(null);
    if (fromList) setListOpen(true);
  };
  const [listOpen, setListOpen] = useState(false);
  const [listFilter, setListFilter] = useState<"all" | "own" | "client">("all");
  const sortedMonth = useMemo(
    () => [...shootings].sort((a, b) => a.shoot_date.localeCompare(b.shoot_date) || a.name.localeCompare(b.name)),
    [shootings],
  );
  const clientCount = shootings.filter((s) => isClientShooting(s)).length;
  const ownCount = shootings.length - clientCount;
  const filteredMonth = sortedMonth.filter((s) =>
    listFilter === "all" ? true : listFilter === "client" ? isClientShooting(s) : !isClientShooting(s),
  );

  return (
    <section className="relative overflow-hidden rounded-3xl border border-rose-200/70 dark:border-white/10 bg-gradient-to-br from-white via-rose-50/40 to-amber-50/30 dark:from-slate-900 dark:via-slate-900/95 dark:to-slate-950 p-4 sm:p-5 shadow-sm flex flex-col h-full">
      <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-gradient-to-br from-rose-400/20 via-pink-400/15 to-amber-400/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-16 h-40 w-40 rounded-full bg-gradient-to-tr from-emerald-400/15 via-teal-400/10 to-transparent blur-3xl" />

      {/* Header */}
      <div className="relative z-10 mb-3.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-rose-500 via-red-500 to-rose-600 text-white shadow-lg shadow-rose-500/30">
            <CalendarDays className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 leading-tight">
            <h2 className="truncate text-sm font-black text-slate-800 dark:text-slate-100">শুটিং ক্যালেন্ডার</h2>
            <p className="truncate text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
              {BN_MONTHS[month]} {toBn(String(year))}
            </p>
            <ShootingTicker
              items={sortedMonth}
              isClient={isClientShooting}
              onPick={(day) => { setFromList(false); setSelectedDate(day); }}
            />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={goToday}
              className="h-7 rounded-full bg-indigo-600 px-2.5 text-[10.5px] font-bold text-white shadow-md shadow-indigo-500/30 transition hover:bg-indigo-700 active:scale-95"
            >
              আজ
            </button>
          )}
          <div className="flex items-center rounded-full border border-rose-200/70 bg-white/85 p-0.5 shadow-2xs backdrop-blur-md dark:border-white/10 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              className="grid h-7 w-7 place-items-center rounded-full text-rose-700 transition hover:bg-rose-100/80 active:scale-90 dark:text-slate-300 dark:hover:bg-slate-700"
              aria-label="আগের মাস"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              className="grid h-7 w-7 place-items-center rounded-full text-rose-700 transition hover:bg-rose-100/80 active:scale-90 dark:text-slate-300 dark:hover:bg-slate-700"
              aria-label="পরের মাস"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Stats — ক্লিক করলে সেই ধরনের শুটিং তালিকা */}
      <div className="relative z-10 mb-3 grid grid-cols-3 gap-1.5">
        {([
          ["all", "মোট", shootings.length, "from-slate-800 to-slate-700 text-white", "text-white/70"],
          ["own", "নিজস্ব", ownCount, "from-emerald-500 to-teal-600 text-white", "text-white/80"],
          ["client", "ক্লায়েন্ট", clientCount, "from-rose-500 to-red-600 text-white", "text-white/80"],
        ] as const).map(([k, label, n, tone, sub]) => (
          <button
            key={k}
            type="button"
            disabled={n === 0}
            onClick={() => { setListFilter(k); setListOpen(true); }}
            className={`group rounded-2xl bg-gradient-to-br ${tone} px-2.5 py-2 text-left shadow-md transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97] disabled:translate-y-0 disabled:opacity-60 disabled:shadow-none`}
          >
            <div className={`text-[10px] font-semibold ${sub}`}>{label}</div>
            <div className="flex items-baseline gap-0.5">
              <span className="text-lg font-black leading-tight">{toBn(n)}</span>
              <span className={`text-[10px] font-bold ${sub}`}>টি</span>
            </div>
          </button>
        ))}
      </div>

      {/* পরবর্তী শুটিং */}
      {nextShooting && (() => {
        const n = daysUntil(nextShooting.shoot_date);
        const client = isClientShooting(nextShooting);
        return (
          <button
            type="button"
            onClick={openNext}
            className="group relative z-10 mb-3 flex w-full items-center gap-2.5 rounded-2xl border border-indigo-200/70 bg-white/85 px-2.5 py-2 text-left shadow-2xs transition hover:border-indigo-300 hover:shadow-md active:scale-[0.99] dark:border-white/10 dark:bg-slate-800/60"
          >
            <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Clock className="h-4 w-4" />
              {n <= 1 && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-amber-400" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">পরবর্তী শুটিং</div>
              <div className="flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${client ? "bg-rose-500" : "bg-emerald-500"}`} />
                <span className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{nextShooting.name}</span>
              </div>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${n <= 1 ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300" : "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"}`}>
              {relLabel(n)}
            </span>
          </button>
        );
      })()}

      {/* Weekdays Header */}
      <div className="relative z-10 mb-1.5 grid grid-cols-7 gap-1 text-center text-[10.5px] font-bold">
        {BN_WEEKDAYS.map((w, idx) => (
          <div
            key={w}
            className={`py-1 ${
              idx === 5
                ? "text-rose-600 dark:text-rose-400"
                : idx === 6
                ? "text-amber-600 dark:text-amber-400"
                : "text-slate-400 dark:text-slate-500"
            }`}
          >
            {w}
          </div>
        ))}
      </div>

      {/* Dates Grid — সোয়াইপ করে মাস বদলানো যায় */}
      <div
        key={`${year}-${month}`}
        className="relative z-10 grid flex-1 grid-cols-7 gap-1 animate-in fade-in duration-300"
        onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
        onTouchEnd={(e) => onTouchEnd(e.changedTouches[0].clientX)}
      >
        {cells.map(({ day: d, inMonth }, i) => {
          if (!inMonth) {
            return (
              <div key={i} className="grid aspect-square place-items-center text-[11px] font-medium text-slate-300 dark:text-slate-700">
                {toBn(d)}
              </div>
            );
          }
          const items = byDay[d] || [];
          const has = items.length > 0;
          const isToday = isCurrentMonth && d === today.getDate();
          const isPast = isPastMonth || (isCurrentMonth && d < today.getDate());
          const isFriday = new Date(year, month, d).getDay() === 5;
          const clientN = items.filter((s) => isClientShooting(s)).length;
          const ownN = items.length - clientN;

          let tone = "border-transparent bg-white/60 text-slate-600 dark:bg-slate-800/40 dark:text-slate-300";
          if (isFriday) tone = "border-transparent bg-rose-50/60 text-rose-500 dark:bg-rose-950/20 dark:text-rose-400";
          if (clientN && ownN) tone = "border-amber-300/80 bg-gradient-to-br from-emerald-100 via-white to-rose-100 text-slate-800 dark:from-emerald-950/60 dark:via-slate-800 dark:to-rose-950/60 dark:text-slate-100";
          else if (clientN) tone = "border-rose-300/80 bg-gradient-to-br from-rose-100 to-rose-50 text-rose-800 dark:from-rose-950/60 dark:to-rose-900/30 dark:text-rose-200";
          else if (ownN) tone = "border-emerald-300/80 bg-gradient-to-br from-emerald-100 to-emerald-50 text-emerald-800 dark:from-emerald-950/60 dark:to-emerald-900/30 dark:text-emerald-200";

          const dots = [
            ...Array(Math.min(ownN, 3)).fill("bg-emerald-500"),
            ...Array(Math.min(clientN, 3)).fill("bg-rose-500"),
          ].slice(0, 4);

          return (
            <button
              type="button"
              key={i}
              disabled={!has && !isToday}
              onClick={() => { setFromList(false); setSelectedDate(fmt(new Date(year, month, d))); }}
              title={items.map((x) => `${x.name}${isClientShooting(x) ? " (ক্লায়েন্ট)" : " (নিজস্ব)"}`).join("\n")}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-xl border text-xs transition-all duration-200 ${tone} ${
                has ? "cursor-pointer font-black shadow-xs hover:-translate-y-0.5 hover:shadow-md active:scale-95" : "font-semibold"
              } ${isPast && !has && !isToday ? "opacity-55" : ""} ${
                isToday ? "!border-indigo-500 ring-2 ring-indigo-400/40 cursor-pointer" : ""
              }`}
            >
              {isToday && (
                <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 rounded-full bg-indigo-600 px-1.5 text-[8px] font-black leading-[13px] text-white shadow-sm">
                  আজ
                </span>
              )}
              <span className={isToday ? "text-indigo-700 dark:text-indigo-300 font-black" : ""}>{toBn(d)}</span>
              {has && (
                <span className="mt-0.5 flex items-center gap-[3px]">
                  {dots.map((c, j) => (
                    <span key={j} className={`h-1.5 w-1.5 rounded-full ${c}`} />
                  ))}
                </span>
              )}
              {items.length > 1 && (
                <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-slate-900 px-1 text-[9px] font-black text-white shadow-sm dark:bg-white dark:text-slate-900">
                  {toBn(items.length)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="relative z-10 mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-rose-200/50 pt-2.5 text-[10.5px] font-semibold text-slate-500 dark:border-white/10 dark:text-slate-400">
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />নিজস্ব</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" />ক্লায়েন্ট</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full ring-2 ring-indigo-500" />আজ</span>
        <span className="hidden sm:inline text-slate-400">· তারিখে চাপ দিন বিস্তারিত দেখতে</span>
      </div>

      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent className="max-h-[85vh] max-w-md overflow-hidden p-0 gap-0 flex flex-col">
          <DialogHeader className="border-b px-5 py-4">
            <DialogTitle className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-xs">
                <Clapperboard className="h-4 w-4" />
              </span>
              <span>{BN_MONTHS[month]} {toBn(String(year))} — মোট {toBn(shootings.length)} টি শুটিং</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex gap-1.5 px-5 pt-3">
            {([
              ["all", `সব ${toBn(shootings.length)}`],
              ["own", `নিজস্ব ${toBn(ownCount)}`],
              ["client", `ক্লায়েন্ট ${toBn(clientCount)}`],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setListFilter(k)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  listFilter === k
                    ? k === "client"
                      ? "border-rose-600 bg-rose-600 text-white"
                      : k === "own"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex-1 space-y-1.5 overflow-y-auto px-5 py-3">
            {filteredMonth.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">কোনো শুটিং নেই</div>
            ) : (
              filteredMonth.map((s) => {
                const client = isClientShooting(s);
                const day = s.shoot_date.slice(0, 10);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { setListOpen(false); setFromList(true); setSelectedDate(day); }}
                    className="flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2 text-left transition hover:border-rose-300 hover:bg-rose-50/40 dark:hover:bg-slate-800 active:scale-[0.99]"
                  >
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-xs ${
                        client ? "bg-gradient-to-br from-rose-500 to-red-600" : "bg-gradient-to-br from-emerald-500 to-teal-600"
                      }`}
                    >
                      <span className="text-sm font-black leading-none">{toBn(day.slice(8, 10))}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{s.name}</div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {BN_WEEKDAYS[new Date(year, month, Number(day.slice(8, 10))).getDay()]}
                        {s.channel ? ` · ${s.channel}` : ""}
                        {s.director ? ` · ${s.director}` : ""}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        client ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {client ? "ক্লায়েন্ট" : "নিজস্ব"}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t px-5 py-2.5 text-center text-[11px] text-muted-foreground">
            কোনো শুটিংয়ে চাপ দিলে হাজিরা ও খরচের বিস্তারিত দেখা যাবে
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedDate} onOpenChange={(o) => !o && setSelectedDate(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 pr-6 text-sm font-bold text-slate-800 dark:text-slate-100">
              <button
                type="button"
                onClick={goBack}
                aria-label="ফিরে যান"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rose-200 bg-white text-rose-600 shadow-2xs transition hover:bg-rose-50 active:scale-95 dark:border-white/10 dark:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-0 truncate">{selectedDate && bnDate(selectedDate)} — {toBn(selectedShootings.length)} টি শুটিং</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {selectedShootings.length === 0 && (
              <div className="rounded-2xl border border-dashed py-8 text-center text-sm text-muted-foreground">এই দিনে কোনো শুটিং নেই</div>
            )}
            {selectedShootings.map((s) => (
              <ShootingDetailCard
                key={s.id}
                shooting={s}
                isClient={isClientShooting(s)}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={goBack}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/60 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 active:scale-[0.99] dark:border-white/10 dark:bg-slate-800 dark:text-rose-300"
          >
            <ChevronLeft className="h-4 w-4" />
            {fromList ? "শুটিং তালিকায় ফিরে যান" : "ক্যালেন্ডারে ফিরে যান"}
          </button>
        </DialogContent>
      </Dialog>
    </section>
  );
}

// প্রতিবার এলোমেলোভাবে একটা ট্রানজিশন বেছে নেওয়া হয়
const TICKER_FX = [
  "slide-in-from-bottom-3",
  "slide-in-from-top-3",
  "slide-in-from-right-8",
  "slide-in-from-left-8",
  "zoom-in-50",
  "zoom-in-125",
  "spin-in-6 zoom-in-90",
  "slide-in-from-bottom-3 zoom-in-75",
  "slide-in-from-right-8 spin-in-3",
  "blur-in",
];

/** হেডারে এই মাসের শুটিংগুলো একটা একটা করে স্লাইড হয়ে দেখায় (নাম · চ্যানেল) */
function ShootingTicker({
  items,
  isClient,
  onPick,
}: {
  items: Shooting[];
  isClient: (s: Shooting) => boolean;
  onPick: (day: string) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [fx, setFx] = useState(0);


  // মাস বদলালে প্রথম থেকে শুরু
  const sig = items.map((s) => s.id).join(",");
  useEffect(() => setIdx(0), [sig]);

  useEffect(() => {
    if (items.length < 2 || paused) return;
    const t = window.setInterval(() => {
      setIdx((i) => (i + 1) % items.length);
      // নতুন শুটিং এলে আগেরটার থেকে আলাদা একটা এলোমেলো ট্রানজিশন
      setFx((prev) => {
        const n = Math.floor(Math.random() * TICKER_FX.length);
        return n === prev ? (n + 1) % TICKER_FX.length : n;
      });
    }, 2800);
    return () => window.clearInterval(t);
  }, [items.length, paused]);

  if (items.length === 0) return null;
  const s = items[idx % items.length];
  const client = isClient(s);
  const day = s.shoot_date.slice(0, 10);

  return (
    <button
      type="button"
      onClick={() => onPick(day)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      title={`${s.name}${s.channel ? " · " + s.channel : ""}`}
      className="mt-0.5 flex h-[18px] w-full min-w-0 items-center overflow-hidden text-left"
      aria-live="polite"
    >
      <span
        key={s.id}
        className={`flex min-w-0 items-center gap-1 animate-in fade-in duration-500 ease-out ${TICKER_FX[fx]}`}
      >
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${client ? "bg-rose-500" : "bg-emerald-500"}`} />
        <span className="shrink-0 text-[10px] font-bold text-slate-400 dark:text-slate-500">
          {toBn(Number(day.slice(8, 10)))}
        </span>
        <span className="min-w-0 truncate text-[11px] font-bold text-slate-700 dark:text-slate-200">{s.name}</span>
        {s.channel && (
          <span
            className={`shrink-0 whitespace-nowrap rounded-full px-1.5 text-[9.5px] font-bold leading-[15px] ${
              client
                ? "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
            }`}
          >
            {s.channel}
          </span>
        )}
      </span>
    </button>
  );
}

type AttRow = {
  id: string;
  rate_override: number | null;
  members: { name: string; rate: number } | null;
};

type ExpRow = { id: string; amount: number; note: string | null };

function ShootingDetailCard({
  shooting: s,
  isClient,
}: {
  shooting: Shooting;
  isClient?: boolean;
}) {
  const summary = useQuery({
    queryKey: ["shooting-summary", s.id],
    queryFn: async () => {
      const { data } = await supabase.rpc("shooting_summary", { _shooting_id: s.id });
      const r = (data as { total_cost?: number; attendance_cost?: number; extra_cost?: number; present_count?: number }[] | null)?.[0];
      return {
        total: Number(r?.total_cost ?? 0),
        att: Number(r?.attendance_cost ?? 0),
        extra: Number(r?.extra_cost ?? 0),
        present: Number(r?.present_count ?? 0),
      };
    },
  });

  const attendance = useQuery({
    queryKey: ["shooting-attendance-detail", s.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select("id, rate_override, members(name, rate)")
        .eq("shooting_id", s.id)
        .eq("present", true);
      if (error) throw error;
      return (data ?? []) as unknown as AttRow[];
    },
  });

  const expenses = useQuery({
    queryKey: ["shooting-expenses-detail", s.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shooting_expenses")
        .select("id, amount, note")
        .eq("shooting_id", s.id);
      if (error) throw error;
      return (data ?? []) as ExpRow[];
    },
  });

  return (
    <div className="rounded-2xl border bg-card p-3 space-y-2.5">
      <div className="flex items-start gap-2">
        <span
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
            isClient ? "bg-red-100 text-red-600" : "bg-emerald-100 text-emerald-600"
          }`}
        >
          <Clapperboard className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold truncate">{s.name}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                isClient
                  ? "bg-red-100 text-red-700 border border-red-200"
                  : "bg-emerald-100 text-emerald-700 border border-emerald-200"
              }`}
            >
              {isClient ? "ক্লায়েন্ট" : "নিজস্ব"}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground mt-0.5">
            {s.channel && <span>চ্যানেল: {s.channel}</span>}
            {s.director && <span>পরিচালক: {s.director}</span>}
            {s.location && (
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="h-3 w-3" />
                {s.location}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-xl bg-primary/10 p-2 text-center">
        <div>
          <div className="text-[10px] text-muted-foreground">হাজিরা</div>
          <div className="text-xs font-bold text-primary">{toBn(summary.data?.present ?? 0)} জন</div>
        </div>
        <div>
          <div className="text-[10px] text-muted-foreground">হাজিরা খরচ</div>
          <div className="text-xs font-bold">{taka(summary.data?.att ?? 0)}</div>
        </div>
        <div>
          <div className="text-[10px] text-muted-foreground">মোট খরচ</div>
          <div className="text-xs font-bold text-primary">{taka(summary.data?.total ?? 0)}</div>
        </div>
      </div>

      <div>
        <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold">
          <Users className="h-3 w-3 text-primary" /> হাজিরা তালিকা
        </div>
        {(attendance.data ?? []).length === 0 ? (
          <div className="rounded-lg bg-muted/30 py-1.5 text-center text-[11px] text-muted-foreground">কেউ ছিল না</div>
        ) : (
          <ul className="space-y-1">
            {(attendance.data ?? []).map((a, i) => {
              const rate = a.rate_override ?? a.members?.rate ?? 0;
              return (
                <li key={a.id} className="flex items-center gap-2 rounded-lg bg-muted/30 px-2 py-1 text-[11px]">
                  <span className="w-4 text-center text-[10px] text-muted-foreground">{toBn(i + 1)}.</span>
                  <div className="min-w-0 flex-1 truncate">{a.members?.name ?? "—"}</div>
                  <span className={`shrink-0 font-semibold ${Number(rate) > 0 ? "text-primary" : "text-muted-foreground"}`}>
                    {Number(rate) > 0 ? taka(Number(rate)) : "মাসিক"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {(expenses.data ?? []).length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold">
            <Receipt className="h-3 w-3 text-primary" /> অতিরিক্ত খরচ
          </div>
          <ul className="space-y-1">
            {(expenses.data ?? []).map((e) => (
              <li key={e.id} className="flex items-center gap-2 rounded-lg bg-muted/30 px-2 py-1 text-[11px]">
                <div className="min-w-0 flex-1 truncate">{e.note || "—"}</div>
                <span className="shrink-0 font-semibold text-primary">{taka(e.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
