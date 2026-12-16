import { createFileRoute, Link, useRouter, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, cloneElement } from "react";
import { supabase } from "@/integrations/supabase/client";
import { mintMemberSessionForAdmin } from "@/lib/admin-member-view.functions";
import { MemberOtpGate } from "@/components/member-otp-gate";
import { Landmark, Smartphone, User as UserIcon, Camera, ArrowLeft, Wallet, ReceiptText, CalendarDays, Gift, Clapperboard, CalendarRange, Plus, Trash2, Handshake, ChevronDown, BadgeCheck, TrendingUp, Coins, Sparkles, MapPin, UserRound, ChevronLeft, ChevronRight, ChevronsUpDown, Users, Check, Sun, Sunrise, Sunset, CloudSun, Moon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  getPublicProfile,
  updatePublicProfilePhoto,
  addPublicMemberAccount,
  deletePublicMemberAccount,
  type PublicProfile,
} from "@/lib/public-profile.functions";
import { smartCropPortrait } from "@/lib/image-crop";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { taka, toBn, bnDate } from "@/lib/format";
import { calculateMemberAverageIncome } from "@/lib/member-income";
import { ACCOUNT_KIND_LABEL, type AccountKind, BD_BANKS } from "@/lib/bd-banks";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { VerifiedBadge } from "@/components/verified-badge";
import { UploadManagerSection } from "@/components/upload-manager-section";
import kmLogo from "@/assets/km-logo.png";

const BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "ক্যাশ",
  bkash: "বিকাশ",
  nagad: "নগদ",
  rocket: "রকেট",
  upay: "উপায়",
  bank: "ব্যাংক",
};

export const Route = createFileRoute("/p/$memberId")({
  validateSearch: (s: Record<string, unknown>) => ({ t: typeof s.t === "string" ? s.t : "" }),
  component: PublicProfilePage,
  errorComponent: ({ error, reset }) => {
    const router = useRouter();
    return (
      <div className="grid min-h-screen place-items-center bg-background px-4 text-center">
        <div className="max-w-sm space-y-3">
          <h1 className="text-lg font-semibold">প্রফাইল লোড হয়নি</h1>
          <p className="text-sm text-muted-foreground">{(error as Error).message}</p>
          <Button onClick={() => { router.invalidate(); reset(); }}>আবার চেষ্টা করুন</Button>
        </div>
      </div>
    );
  },
  notFoundComponent: () => (
    <div className="grid min-h-screen place-items-center bg-background px-4 text-center">
      <div>
        <h1 className="text-2xl font-bold">প্রফাইল পাওয়া যায়নি</h1>
        <Link to="/" className="mt-3 inline-flex text-sm text-primary underline">হোম</Link>
      </div>
    </div>
  ),
  head: () => ({
    meta: [
      { title: "সদস্য প্রফাইল — Kuakata Multimedia Finance" },
      { name: "description", content: "মোবাইল OTP দিয়ে লগইন করে নিজের হিসাব দেখুন" },
      { property: "og:title", content: "সদস্য প্রফাইল — Kuakata Multimedia Finance" },
      { property: "og:description", content: "মোবাইল OTP দিয়ে লগইন করে নিজের হিসাব দেখুন" },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function PublicProfilePage() {
  const { memberId } = Route.useParams();
  const storageKey = `km-member-session:${memberId}`;
  const [session, setSession] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    let mounted = true;

    // সদস্য বদলালে আগের সদস্যের সেশন দিয়ে লোড না হয়
    setSession(null);
    setReady(false);

    async function initSession() {
      // 1. Is the viewer a logged-in KM Finance admin? (checked even when a member session is stored)
      let isAdmin = false;
      try {
        const { data: authData } = await supabase.auth.getSession();
        if (authData.session?.user) {
          const { data: hasRole } = await supabase.rpc("has_role", {
            _user_id: authData.session.user.id,
            _role: "admin",
          });
          isAdmin = !!hasRole;
        }
      } catch (err) {
        console.warn("Admin role check:", err);
      }
      if (mounted) setIsAdminUser(isAdmin);

      // 2. Reuse a member session already saved in localStorage
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        if (mounted) {
          setSession(stored);
          setReady(true);
        }
        return;
      }

      // 3. No member session — admins get one minted automatically
      try {
        if (isAdmin) {
          const res = await mintMemberSessionForAdmin({ data: { memberId } });
          if (res?.session && mounted) {
            localStorage.setItem(storageKey, res.session);
            setSession(res.session);
            setReady(true);
            return;
          }
        }
      } catch (err) {
        console.warn("Admin auto-mint session check:", err);
      }

      if (mounted) {
        setReady(true);
      }
    }

    initSession();
    return () => {
      mounted = false;
    };
  }, [memberId, storageKey]);

  // ইনস্টল করলে যেন সরাসরি সদস্যের প্রফাইল খোলে — পেজভিত্তিক ম্যানিফেস্ট
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (link) link.href = `/api/public/manifest?memberId=${memberId}`;
  }, [memberId]);

  const q = useQuery({
    queryKey: ["member-profile", memberId, session],
    queryFn: () => getPublicProfile({ data: { memberId, token: session! } }),
    enabled: !!session,
    retry: false,
  });

  // If query returns error (e.g. token expired), check if user is admin and re-mint
  useEffect(() => {
    if (q.isError) {
      supabase.auth.getSession().then(async ({ data: authData }) => {
        if (authData.session?.user) {
          const { data: hasRole } = await supabase.rpc("has_role", {
            _user_id: authData.session.user.id,
            _role: "admin",
          });
          if (hasRole) {
            setIsAdminUser(true);
            try {
              const res = await mintMemberSessionForAdmin({ data: { memberId } });
              if (res?.session) {
                localStorage.setItem(storageKey, res.session);
                setSession(res.session);
                q.refetch();
              }
            } catch {}
          }
        }
      });
    }
  }, [q.isError, memberId, storageKey]);

  const logout = () => {
    localStorage.removeItem(storageKey);
    setSession(null);
  };

  if (!ready || (session && q.isLoading)) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!session || q.isError) {
    return (
      <MemberOtpGate
        memberId={memberId}
        error={q.isError ? (q.error as Error).message : null}
        onLogin={(s) => {
          localStorage.setItem(storageKey, s);
          setSession(s);
        }}
      />
    );
  }

  return (
    <ProfileView
      key={memberId}
      data={q.data!}
      token={session}
      refetch={() => q.refetch()}
      onLogout={logout}
      isAdminView={isAdminUser}
    />
  );
}



function ProfileView({
  data,
  token,
  refetch,
  onLogout,
  isAdminView,
}: {
  data: PublicProfile;
  token: string;
  refetch: () => void;
  onLogout: () => void;
  isAdminView?: boolean;
}) {
  const { member, balance, general_balance, channel_accounts, accounts, shootings_count, range } = data;

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const [preset, setPreset] = useState<"28d" | "this" | "last" | "custom" | "all">("28d");
  const [cFrom, setCFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [cTo, setCTo] = useState(iso(now));
  const [view, setView] = useState<"all" | "attendance" | "payments">("all");
  const showAtt = view !== "payments";
  const showPay = view !== "attendance";
  let fFrom = "", fTo = "", periodLabel = "সব সময়";
  if (preset === "28d") {
    // আজ সহ শেষ ২৮ দিন
    fFrom = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 27));
    fTo = iso(now);
    periodLabel = "শেষ ২৮ দিন";
  } else if (preset === "this") {
    fFrom = iso(new Date(now.getFullYear(), now.getMonth(), 1));
    fTo = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    periodLabel = `${BN_MONTHS[now.getMonth()]} ${toBn(String(now.getFullYear()))}`;
  } else if (preset === "last") {
    const l = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    fFrom = iso(l);
    fTo = iso(new Date(l.getFullYear(), l.getMonth() + 1, 0));
    periodLabel = `${BN_MONTHS[l.getMonth()]} ${toBn(String(l.getFullYear()))}`;
  } else if (preset === "custom") {
    fFrom = cFrom; fTo = cTo;
    periodLabel = `${cFrom ? bnDate(cFrom) : "শুরু"} — ${cTo ? bnDate(cTo) : "এখন"}`;
  }
  const inRange = (d: string) => {
    const x = d.slice(0, 10);
    return (!fFrom || x >= fFrom) && (!fTo || x <= fTo);
  };
  const shootings = data.shootings.filter((s) => inRange(s.shoot_date));
  const payments = data.payments.filter((p) => inRange(p.paid_at));
  const salaries = data.salaries.filter((s: { month: string }) => inRange(s.month));
  const bonuses = data.bonuses.filter((b: { given_at: string }) => inRange(b.given_at));
  const monthLabel = periodLabel;
  const totalEarned = data.shootings.reduce((a, s) => a + s.earned, 0);
  const monthShootings = shootings;
  const monthEarned = shootings.reduce((a, s) => a + s.earned, 0);
  const totalPaid = data.payments.reduce((a, p) => a + p.amount, 0);
  const monthPayments = payments;
  const monthPaid = payments.reduce((a, p) => a + p.amount, 0);
  const allPayments = [...payments].sort((a, b) => b.paid_at.localeCompare(a.paid_at));
  const channelNameOf = (id: string | null) => (id ? channel_accounts.find((c) => c.id === id)?.name ?? "শেয়ার চ্যানেল" : null);
  const byDateDesc = <T extends { shoot_date: string }>(arr: T[]) => [...arr].sort((a, b) => b.shoot_date.localeCompare(a.shoot_date));
  const hour = now.getHours();
  const greeting =
    hour >= 5 && hour < 12 ? "শুভ সকাল" :
    hour >= 12 && hour < 16 ? "শুভ দুপুর" :
    hour >= 16 && hour < 18 ? "শুভ বিকেল" :
    hour >= 18 && hour < 20 ? "শুভ সন্ধ্যা" : "শুভ রাত্রি";
  const firstName = member.name.trim().split(/\s+/)[0] ?? member.name;
  const dayTheme =
    hour >= 5 && hour < 12 ? { bg: "from-amber-400 via-orange-400 to-rose-500", shadow: "shadow-orange-500/30", Icon: Sunrise } :
    hour >= 12 && hour < 16 ? { bg: "from-sky-400 via-cyan-500 to-emerald-500", shadow: "shadow-cyan-500/30", Icon: Sun } :
    hour >= 16 && hour < 18 ? { bg: "from-orange-400 via-pink-500 to-fuchsia-600", shadow: "shadow-pink-500/30", Icon: CloudSun } :
    hour >= 18 && hour < 20 ? { bg: "from-fuchsia-500 via-purple-600 to-indigo-600", shadow: "shadow-purple-500/30", Icon: Sunset } :
    { bg: "from-indigo-600 via-violet-700 to-slate-900", shadow: "shadow-indigo-500/30", Icon: Moon };

  const [photoUrl, setPhotoUrl] = useState<string | null>(member.photo_signed_url);

  const incomeStats = calculateMemberAverageIncome({
    memberType: member.type,
    memberRate: member.rate,
    shootings: data.shootings,
    salaries: data.salaries,
    bonuses: data.bonuses,
  });

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50/60 via-background to-background pb-20">
      <div className="mx-auto max-w-md px-4 pt-6">
        <div className="mb-3 flex items-center justify-between">
          <Link
            to={isAdminView ? "/dashboard" : "/"}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-zinc-800 px-3 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {isAdminView ? "ড্যাশবোর্ড" : "হোম"}
          </Link>
          {isAdminView ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[10px] font-bold text-rose-700 shadow-2xs">
              👑 অ্যাডমিন ভিউ (লগইন সক্রিয়)
            </span>
          ) : (
            <button onClick={onLogout} className="text-xs text-muted-foreground underline cursor-pointer">
              লগআউট
            </button>
          )}
        </div>

        {isAdminView && <AdminMemberSwitcher currentId={member.id} />}

        {/* ── Welcome note ── */}
        <div className={cn("relative mb-4 flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r px-4 py-3 text-white shadow-md", dayTheme.bg, dayTheme.shadow)}>
          <div className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/20" />
          <div className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:14px_14px]" />
          <span className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1 shadow-md ring-2 ring-white/60">
            <img src={kmLogo} alt="Kuakata Multimedia" className="h-full w-full object-contain" />
          </span>
          <div className="relative min-w-0 flex-1">
            <div className="truncate text-[15px] font-extrabold leading-tight">{greeting}, {firstName}! 👋</div>
            <div className="text-xs font-medium text-white/90">Welcome to Kuakata Multimedia</div>
          </div>
          <dayTheme.Icon className="relative h-6 w-6 shrink-0 text-white/80" />
        </div>

        {/* ── Profile hero ── */}
        <div className="overflow-hidden rounded-3xl border border-slate-200/70 bg-card shadow-[0_24px_60px_-28px_rgba(6,78,59,0.45)] dark:border-zinc-800">
          <div className="relative h-24 bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-500">
            <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:14px_14px]" />
            <span className={cn(
              "absolute right-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur",
              member.type === "daily" ? "bg-amber-300/90 text-amber-950" : "bg-white/90 text-emerald-800",
            )}>
              {member.type === "daily" ? "দৈনিক সদস্য" : "মাসিক সদস্য"}
            </span>
          </div>

          <div className="-mt-12 flex flex-col items-center px-5 text-center">
            <div className="relative">
              <div className="grid h-24 w-24 place-items-center overflow-hidden rounded-full bg-emerald-50 ring-4 ring-card shadow-xl">
                {photoUrl ? (
                  <img src={photoUrl} alt={member.name} className="h-full w-full object-cover" />
                ) : (
                  <UserIcon className="h-10 w-10 text-emerald-700/60" />
                )}
              </div>
              {member.has_phone && (
                <ChangePhotoDialog
                  memberId={member.id}
                  token={token}
                  phoneMasked={member.phone_masked}
                  onUpdated={(url) => setPhotoUrl(url)}
                />
              )}
            </div>
            <h1 className="mt-3 inline-flex items-center gap-1.5 text-[22px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
              {member.name}
              {member.is_verified && <VerifiedBadge className="h-6 w-6" />}
            </h1>
            {member.role && (
              <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" /> {member.role}
              </div>
            )}
            {(range.from || range.to) && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <CalendarRange className="h-3.5 w-3.5" />
                {range.from ? bnDate(range.from) : "শুরু"} — {range.to ? bnDate(range.to) : "এখন"}
              </div>
            )}
          </div>

          {/* Balance highlight */}
          <div className="px-4 pt-5">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 p-4 ring-1 ring-emerald-100 dark:from-emerald-950/50 dark:to-teal-950/30 dark:ring-emerald-900/60">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wide text-emerald-800/70 dark:text-emerald-200/70">মোট পাওনা ব্যালেন্স</div>
                  <div className={cn("mt-0.5 text-3xl font-extrabold tabular-nums tracking-tight", balance > 0 ? "text-emerald-700 dark:text-emerald-300" : "text-slate-800 dark:text-white")}>
                    {taka(balance)}
                  </div>
                </div>
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-emerald-700 shadow-sm dark:bg-emerald-900/60 dark:text-emerald-200">
                  <Wallet className="h-6 w-6" />
                </span>
              </div>
              {channel_accounts.length > 0 && (
                <div className="mt-3 space-y-1.5 border-t border-emerald-200/70 pt-3 text-xs dark:border-emerald-900">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-emerald-900/70 dark:text-emerald-100/70">সাধারণ হিসাব</span>
                    <b className="tabular-nums">{taka(general_balance)}</b>
                  </div>
                  {channel_accounts.map((channel) => (
                    <div key={channel.id} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-emerald-900/70 dark:text-emerald-100/70">{channel.name}</span>
                      <b className={cn("tabular-nums", channel.balance > 0 && "text-emerald-700 dark:text-emerald-300")}>{taka(channel.balance)}</b>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* KPI row */}
          <div className="grid grid-cols-3 divide-x divide-slate-100 px-2 py-4 dark:divide-zinc-800">
            <Kpi
              tone="sky"
              icon={<TrendingUp className="h-4 w-4" />}
              label="গড় মাসিক আয়"
              value={taka(incomeStats.avgMonthlyIncome)}
              sub={incomeStats.activeMonthsCount > 0 ? `${toBn(incomeStats.activeMonthsCount)} মাসের গড়` : undefined}
            />
            <Kpi
              tone="amber"
              icon={<Coins className="h-4 w-4" />}
              label={member.type === "daily" ? "দৈনিক রেট" : "মাসিক বেতন"}
              value={taka(member.rate)}
            />
            <Kpi
              tone="violet"
              icon={<Clapperboard className="h-4 w-4" />}
              label="মোট শুটিং"
              value={toBn(String(shootings_count))}
            />
          </div>
        </div>

        {/* ── Filters ── */}
        <div className="sticky top-2 z-10 mt-4 rounded-2xl border border-slate-200/70 bg-card/95 p-2 shadow-sm backdrop-blur dark:border-zinc-800">
          <div className="space-y-2">
            <Select value={view} onValueChange={(v) => setView(v as typeof view)}>
              <SelectTrigger className="h-9 w-full rounded-xl text-xs font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">সব হিসাব</SelectItem>
                <SelectItem value="attendance">শুধু হাজিরা</SelectItem>
                <SelectItem value="payments">শুধু পেমেন্ট</SelectItem>
              </SelectContent>
            </Select>
            <div className="grid grid-cols-5 gap-0.5 rounded-xl bg-muted p-0.5">
              {([["28d", "২৮ দিন"], ["this", "এই মাস"], ["last", "গত মাস"], ["custom", "কাস্টম"], ["all", "সব"]] as const).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => setPreset(k)}
                  className={cn(
                    "rounded-[10px] px-1 py-1.5 text-[11px] font-semibold transition",
                    preset === k ? "bg-emerald-600 text-white shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          {preset === "custom" && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Input type="date" value={cFrom} onChange={(e) => setCFrom(e.target.value)} />
              <Input type="date" value={cTo} onChange={(e) => setCTo(e.target.value)} />
            </div>
          )}
        </div>

        {/* আপলোড ম্যানেজারের দায়িত্ব থাকলে সব শুটিং ও আপলোড আপডেট */}
        {member.can_manage_uploads && <UploadManagerSection memberId={member.id} token={token} />}

        {/* ── Summary ── */}
        <Section icon={<CalendarRange className="h-4 w-4" />} title={`হিসাব — ${monthLabel}`}>
          <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-card dark:border-zinc-800">
            <div className={cn("grid items-center gap-x-4 border-b bg-muted/40 px-4 py-2 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground", preset === "all" ? "grid-cols-[1fr_auto]" : "grid-cols-[1fr_auto_auto]")}>
              <span />
              {preset !== "all" && <span className="w-20 text-right">এই সময়ে</span>}
              <span className="w-20 text-right">সব সময়</span>
            </div>
            <SummaryRow
              single={preset === "all"}
              label="হাজিরা"
              period={toBn(String(monthShootings.length))}
              total={toBn(String(data.shootings.length))}
            />
            {member.type === "daily" && (
              <SummaryRow single={preset === "all"} label="হাজিরা আয়" period={taka(monthEarned)} total={taka(totalEarned)} />
            )}
            <SummaryRow
              single={preset === "all"}
              label="পেমেন্ট সংখ্যা"
              period={`${toBn(String(monthPayments.length))}টি`}
              total={`${toBn(String(data.payments.length))}টি`}
            />
            <SummaryRow single={preset === "all"} label="মোট পেমেন্ট" period={taka(monthPaid)} total={taka(totalPaid)} strong />
          </div>
        </Section>

        {showAtt && (
          <ShootingsSection
            shootings={byDateDesc(shootings)}
            periodLabel={monthLabel}
            showEarned={member.type === "daily"}
          />
        )}

        {showAtt && (data.directed_shootings?.length ?? 0) > 0 && (
          <DirectedShootingsSection
            all={data.directed_shootings}
            shootings={data.directed_shootings.filter((s) => inRange(s.shoot_date))}
            periodLabel={monthLabel}
          />
        )}

        {/* চ্যানেল অনুযায়ী আয় — শুধু অ্যাডমিন দেখবে, সদস্য নয় */}
        {isAdminView && showAtt && member.type === "daily" && (
          <ChannelIncomeSection
            shootings={shootings}
            sharedChannels={channel_accounts}
            periodLabel={monthLabel}
          />
        )}

        {view === "all" && <Section
          icon={<Wallet className="h-4 w-4" />}
          title="পেমেন্ট একাউন্ট"
          action={
            <AddAccountDialog
              memberId={member.id}
              token={token}
              phoneMasked={member.phone_masked}
              onAdded={refetch}
            />
          }
        >
          {accounts.length === 0 ? (
            <Empty>কোনো একাউন্ট যোগ করা হয়নি — উপরের "যোগ" বাটনে চাপ দিয়ে যোগ করুন</Empty>
          ) : (
            <ul className="space-y-2">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-start gap-3 rounded-2xl border bg-card p-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    {a.kind === "bank" ? <Landmark className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-medium">
                      {ACCOUNT_KIND_LABEL[a.kind as AccountKind] ?? a.kind}
                      {a.kind === "bank" && a.bank_name ? ` — ${a.bank_name}` : ""}
                    </div>
                    <div className="font-mono text-base">{toBn(a.account_number)}</div>
                    {(a.account_holder || a.branch) && (
                      <div className="text-muted-foreground">
                        {a.account_holder}{a.account_holder && a.branch ? " • " : ""}{a.branch}
                      </div>
                    )}
                  </div>
                  <DeleteAccountButton
                    memberId={member.id}
                    token={token}
                    phoneMasked={member.phone_masked}
                    accountId={a.id}
                    onDeleted={refetch}
                  />
                </li>
              ))}
            </ul>
          )}
        </Section>}

        {showPay && salaries.length > 0 && (
          <Section icon={<CalendarDays className="h-4 w-4" />} title="মাসিক বেতন">
            <ul className="divide-y rounded-2xl border bg-card">
              {salaries.map((s) => (
                <li key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span>{bnDate(s.month)}</span>
                  <span className="font-semibold">{taka(s.amount)}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {showPay && bonuses.length > 0 && (
          <Section icon={<Gift className="h-4 w-4" />} title="বোনাস">
            <ul className="divide-y rounded-2xl border bg-card">
              {bonuses.map((b) => (
                <li key={b.id} className="flex items-start justify-between gap-2 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div>{bnDate(b.given_at)}</div>
                    {b.note && <div className="truncate text-xs text-muted-foreground">{b.note}</div>}
                  </div>
                  <span className="font-semibold text-success">+{taka(b.amount)}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {showPay && <Section icon={<ReceiptText className="h-4 w-4" />} title={`পেমেন্ট হিস্টরি (${toBn(String(allPayments.length))})`}>
          <CollapsibleList
            items={allPayments}
            itemKey={(p) => p.id}
            empty="এখনও কোনো পেমেন্ট নেই"
            renderItem={(p) => <PaymentRow p={p} channelName={channelNameOf(p.channel_id)} />}
          />
        </Section>}
      </div>
    </div>
  );
}

function Stat({ label, value, accent = "", sub }: { label: string; value: string; accent?: string; sub?: string }) {
  return (
    <div className="rounded-2xl border bg-muted/40 px-3 py-2 text-center">
      <div className="text-[10.5px] text-muted-foreground">{label}</div>
      <div className={`text-base font-bold ${accent}`}>{value}</div>
      {sub && <div className="text-[10px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

// অ্যাডমিন ভিউ থেকে অন্য সদস্যের ড্যাশবোর্ডে যাওয়ার জন্য
function AdminMemberSwitcher({ currentId }: { currentId: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { data: members = [], isLoading } = useQuery({
    queryKey: ["admin-member-switcher"],
    queryFn: async () => {
      const { data, error } = await supabase.from("members").select("id, name, role, type").order("name");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60,
  });
  const idx = members.findIndex((m) => m.id === currentId);
  const go = (id: string) => {
    setOpen(false);
    if (id !== currentId) navigate({ to: "/p/$memberId", params: { memberId: id }, search: { t: "" } });
  };
  const prev = idx > 0 ? members[idx - 1] : null;
  const next = idx >= 0 && idx < members.length - 1 ? members[idx + 1] : null;

  return (
    <div className="mb-4 flex items-center gap-2 rounded-2xl border border-rose-100 bg-white/85 p-2 shadow-sm backdrop-blur dark:border-rose-900/40 dark:bg-zinc-900/70">
      <button
        type="button"
        disabled={!prev}
        onClick={() => prev && go(prev.id)}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-600 transition hover:bg-muted disabled:opacity-30 dark:text-zinc-300"
        aria-label="আগের সদস্য"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl border bg-card px-3 text-left text-xs font-semibold transition hover:bg-muted/60"
          >
            <Users className="h-3.5 w-3.5 shrink-0 text-rose-600" />
            <span className="min-w-0 flex-1 truncate">
              {isLoading ? "সদস্য লোড হচ্ছে…" : `সদস্য বদলান${idx >= 0 ? ` (${toBn(String(idx + 1))}/${toBn(String(members.length))})` : ""}`}
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0" align="center">
          <Command>
            <CommandInput placeholder="নাম বা পদবি দিয়ে খুঁজুন…" />
            <CommandList className="max-h-72">
              <CommandEmpty>কোনো সদস্য পাওয়া যায়নি</CommandEmpty>
              <CommandGroup>
                {members.map((m) => (
                  <CommandItem key={m.id} value={`${m.name} ${m.role ?? ""} ${m.id}`} onSelect={() => go(m.id)} className="gap-2">
                    <Check className={cn("h-3.5 w-3.5 shrink-0", m.id === currentId ? "opacity-100 text-emerald-600" : "opacity-0")} />
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    {m.role && <span className="shrink-0 text-[10px] text-muted-foreground">{m.role}</span>}
                    <span className={cn(
                      "shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold",
                      m.type === "daily" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800",
                    )}>
                      {m.type === "daily" ? "দৈনিক" : "মাসিক"}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <button
        type="button"
        disabled={!next}
        onClick={() => next && go(next.id)}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-600 transition hover:bg-muted disabled:opacity-30 dark:text-zinc-300"
        aria-label="পরের সদস্য"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

const BN_MONTHS_SHORT = ["জানু", "ফেব্রু", "মার্চ", "এপ্রি", "মে", "জুন", "জুলা", "আগ", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];

function ShootingsSection({ shootings, periodLabel, showEarned }: { shootings: PublicProfile["shootings"]; periodLabel: string; showEarned: boolean }) {
  const [open, setOpen] = useState(false);
  const limit = 4;
  const visible = open ? shootings : shootings.slice(0, limit);
  const totalEarned = shootings.reduce((a, s) => a + s.earned, 0);

  return (
    <Section icon={<Clapperboard className="h-4 w-4" />} title={`আমার শুটিং (${toBn(String(shootings.length))})`}>
      {shootings.length === 0 ? (
        <Empty>{periodLabel} — এই সময়ে কোনো শুটিংয়ে হাজিরা নেই</Empty>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-600 px-4 py-3 text-white shadow-sm">
            <div>
              <div className="text-[10.5px] font-medium uppercase tracking-wide text-white/75">{periodLabel}</div>
              <div className="text-sm font-semibold">{toBn(String(shootings.length))}টি শুটিংয়ে উপস্থিত</div>
            </div>
            {showEarned && (
              <div className="text-right">
                <div className="text-[10.5px] text-white/75">মোট আয়</div>
                <div className="text-lg font-extrabold tabular-nums">{taka(totalEarned)}</div>
              </div>
            )}
          </div>

          <ul className="space-y-2">
            {visible.map((s) => {
              const d = new Date(s.shoot_date);
              const valid = !Number.isNaN(d.getTime());
              return (
                <li key={s.id} className="flex items-stretch gap-3 rounded-2xl border border-slate-200/70 bg-card p-2.5 shadow-2xs dark:border-zinc-800">
                  <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-emerald-50 py-1.5 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                    <span className="text-lg font-extrabold leading-none">{valid ? toBn(String(d.getDate())) : "—"}</span>
                    <span className="mt-0.5 text-[10px] font-semibold">{valid ? BN_MONTHS_SHORT[d.getMonth()] : ""}</span>
                  </div>
                  <div className="min-w-0 flex-1 py-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">{s.name || "শুটিং"}</div>
                      {showEarned && <span className="shrink-0 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{taka(s.earned)}</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
                      {s.director && (
                        <span className="inline-flex items-center gap-1"><UserRound className="h-3 w-3" />{s.director}</span>
                      )}
                      {s.location && (
                        <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{s.location}</span>
                      )}
                      {s.channel && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{s.channel}</span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <BadgeCheck className="h-3 w-3" /> উপস্থিত
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {shootings.length > limit && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border bg-primary/5 px-3 py-2 text-xs font-semibold text-primary transition hover:bg-primary/10"
            >
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-300", open && "rotate-180")} />
              {open ? "কম দেখুন" : `সব শুটিং দেখুন (আরও ${toBn(String(shootings.length - limit))}টি)`}
            </button>
          )}
        </div>
      )}
    </Section>
  );
}

// পরিচালক হিসেবে করা শুটিং — সদস্যের নাম পরিচালক তালিকায় থাকলে দেখা যাবে
function DirectedShootingsSection({ all, shootings, periodLabel }: {
  all: PublicProfile["directed_shootings"];
  shootings: PublicProfile["directed_shootings"];
  periodLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const limit = 4;
  const visible = open ? shootings : shootings.slice(0, limit);
  const channelCount = new Set(all.map((s) => s.channel).filter(Boolean)).size;

  return (
    <Section icon={<Clapperboard className="h-4 w-4" />} title={`পরিচালক হিসেবে শুটিং (${toBn(String(shootings.length))})`}>
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-gradient-to-r from-violet-700 via-purple-600 to-fuchsia-600 px-3 py-3 text-center text-white shadow-sm">
          <div>
            <div className="text-lg font-extrabold leading-tight tabular-nums">{toBn(String(shootings.length))}</div>
            <div className="text-[10px] text-white/75">{periodLabel}</div>
          </div>
          <div className="border-x border-white/20">
            <div className="text-lg font-extrabold leading-tight tabular-nums">{toBn(String(all.length))}</div>
            <div className="text-[10px] text-white/75">সব সময়</div>
          </div>
          <div>
            <div className="text-lg font-extrabold leading-tight tabular-nums">{toBn(String(channelCount))}</div>
            <div className="text-[10px] text-white/75">চ্যানেল</div>
          </div>
        </div>

        {shootings.length === 0 ? (
          <Empty>{periodLabel} — এই সময়ে পরিচালনা করা কোনো শুটিং নেই</Empty>
        ) : (
          <ul className="space-y-2">
            {visible.map((s) => {
              const [y, m, d] = s.shoot_date.slice(0, 10).split("-").map(Number);
              const valid = !!y && !!m && !!d;
              return (
                <li key={s.id} className="flex items-stretch gap-3 rounded-2xl border border-slate-200/70 bg-card p-2.5 shadow-2xs dark:border-zinc-800">
                  <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-violet-50 py-1.5 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200">
                    <span className="text-lg font-extrabold leading-none">{valid ? toBn(String(d)) : "—"}</span>
                    <span className="mt-0.5 text-[10px] font-semibold">{valid ? BN_MONTHS_SHORT[m - 1] : ""}</span>
                  </div>
                  <div className="min-w-0 flex-1 py-0.5">
                    <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">{s.name || "শুটিং"}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
                      {s.channel && (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-medium text-violet-800 dark:bg-violet-950/50 dark:text-violet-200">{s.channel}</span>
                      )}
                      {s.location && (
                        <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{s.location}</span>
                      )}
                      {valid && y !== new Date().getFullYear() && <span>{toBn(String(y))}</span>}
                      {s.attended && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <BadgeCheck className="h-3 w-3" /> হাজিরা
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {shootings.length > limit && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-100 dark:bg-violet-950/30 dark:text-violet-300"
          >
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-300", open && "rotate-180")} />
            {open ? "কম দেখুন" : `সব দেখুন (আরও ${toBn(String(shootings.length - limit))}টি)`}
          </button>
        )}
      </div>
    </Section>
  );
}

// চ্যানেল অনুযায়ী আয় — শেয়ার চ্যানেল ও অন্য চ্যানেল; যে চ্যানেলে আয় নেই সেটা দেখানো হয় না
function ChannelIncomeSection({ shootings, sharedChannels, periodLabel }: {
  shootings: PublicProfile["shootings"];
  sharedChannels: PublicProfile["channel_accounts"];
  periodLabel: string;
}) {
  const shared = new Map(sharedChannels.map((c) => [c.name, c]));
  const groups = new Map<string, { name: string; earned: number; count: number }>();
  for (const s of shootings) {
    const name = s.channel?.trim();
    if (!name) continue;
    const g = groups.get(name) ?? { name, earned: 0, count: 0 };
    g.earned += s.earned;
    g.count += 1;
    groups.set(name, g);
  }
  const rows = [...groups.values()].filter((g) => g.earned > 0).sort((a, b) => b.earned - a.earned);
  if (rows.length === 0) return null;
  const total = rows.reduce((a, r) => a + r.earned, 0);

  return (
    <Section icon={<Handshake className="h-4 w-4" />} title="চ্যানেল অনুযায়ী আয়">
      <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-card dark:border-zinc-800">
        <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-2 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
          <span>{periodLabel}</span>
          <span>মোট {taka(total)}</span>
        </div>
        <ul className="divide-y">
          {rows.map((r) => {
            const sc = shared.get(r.name);
            const pct = total > 0 ? Math.round((r.earned / total) * 100) : 0;
            return (
              <li key={r.name} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">{r.name}</span>
                      <span className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        sc ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200" : "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300",
                      )}>
                        {sc ? "শেয়ার চ্যানেল" : "অন্য চ্যানেল"}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {toBn(String(r.count))}টি হাজিরা
                      {sc && <> • পেয়েছেন {taka(sc.paid)} • পাওনা <b className={sc.balance > 0 ? "text-emerald-700 dark:text-emerald-300" : ""}>{taka(sc.balance)}</b></>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{taka(r.earned)}</div>
                    <div className="text-[10px] text-muted-foreground">{toBn(String(pct))}%</div>
                  </div>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", sc ? "bg-amber-500" : "bg-emerald-600")} style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </Section>
  );
}

const KPI_TONE = {
  sky: "from-sky-400 to-blue-600 shadow-sky-500/30",
  amber: "from-amber-400 to-orange-500 shadow-orange-500/30",
  violet: "from-violet-500 to-fuchsia-600 shadow-fuchsia-500/30",
} as const;

function Kpi({ icon, label, value, sub, tone = "sky" }: { icon: React.ReactNode; label: string; value: string; sub?: string; tone?: keyof typeof KPI_TONE }) {
  return (
    <div className="flex min-w-0 flex-col items-center px-1 text-center">
      <span className={cn("mb-1.5 grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md", KPI_TONE[tone])}>
        {icon}
      </span>
      <div className="truncate text-base font-bold tabular-nums text-slate-900 dark:text-white">{value}</div>
      <div className="text-[10.5px] font-medium text-muted-foreground">{label}</div>
      {sub && <div className="text-[9.5px] text-muted-foreground/80">{sub}</div>}
    </div>
  );
}

function SummaryRow({ label, period, total, strong, single }: { label: string; period: string; total: string; strong?: boolean; single?: boolean }) {
  const main = cn("w-20 text-right tabular-nums", strong ? "font-bold text-emerald-700 dark:text-emerald-300" : "font-semibold");
  return (
    <div className={cn("grid items-center gap-x-4 border-b px-4 py-2.5 text-sm last:border-b-0", single ? "grid-cols-[1fr_auto]" : "grid-cols-[1fr_auto_auto]", strong && "bg-emerald-50/50 dark:bg-emerald-950/20")}>
      <span className="text-muted-foreground">{label}</span>
      {!single && <span className={main}>{period}</span>}
      <span className={single ? main : "w-20 text-right tabular-nums text-muted-foreground"}>{total}</span>
    </div>
  );
}

function Section({ icon, title, children, action }: { icon: React.ReactNode; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="mt-6">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-zinc-100">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">{icon}</span>
          {title}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-dashed bg-card p-4 text-center text-xs text-muted-foreground">{children}</div>;
}

// তালিকার শেষের ৩ট (সবচেয়ে নতুন) দেখায় — বাকিসব "বিস্তারিত" বাটনে ক্লিক করলে খুলে যাব
function CollapsibleList<T>({ items, limit = 3, itemKey, renderItem, empty }: {
  items: T[];
  limit?: number;
  itemKey: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
  empty?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (items.length === 0) return empty ? <Empty>{empty}</Empty> : null;
  const head = items.slice(0, limit);
  const tail = items.slice(limit);
  const row = (it: T) => cloneElement(renderItem(it) as React.ReactElement, { key: itemKey(it) });
  return (
    <div className="space-y-2">
      <ul className={cn("divide-y border bg-card", open && tail.length > 0 ? "rounded-t-2xl border-b-0" : "rounded-2xl")}>
        {head.map(row)}
      </ul>
      {open && tail.length > 0 && (
        <ul className="animate-in fade-in slide-in-from-top-2 duration-300 divide-y rounded-b-2xl border bg-card">
          {tail.map(row)}
        </ul>
      )}
      {tail.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-center gap-1.5 rounded-2xl border bg-primary/5 px-3 py-2 text-xs font-semibold text-primary transition hover:bg-primary/10 active:scale-[0.99]"
        >
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-300", open && "rotate-180")} />
          {open ? "আঙুস্টান করুন" : `বিস্তারিত দেখুন (আরও ${toBn(String(tail.length))}ট)`}
        </button>
      )}
    </div>
  );
}

function PaymentRow({ p, channelName }: { p: PublicProfile["payments"][number]; channelName: string | null }) {
  return (
    <li className="flex items-start justify-between gap-2 px-3 py-2 text-sm">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>{bnDate(p.paid_at)}</span>
          {p.method && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
              {PAYMENT_METHOD_LABEL[p.method] ?? p.method}
            </span>
          )}
          {channelName && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              {channelName}
            </span>
          )}
        </div>
        {p.bank_account_number && (
          <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
            A/C: {toBn(p.bank_account_number)}
          </div>
        )}
        {p.note && <div className="truncate text-xs text-muted-foreground">{p.note}</div>}
      </div>
      <span className="font-semibold">{taka(p.amount)}</span>
    </li>
  );
}

function ChangePhotoDialog({
  memberId,
  token,
  phoneMasked,
  onUpdated,
}: { memberId: string; token: string; phoneMasked: string | null; onUpdated: (url: string | null) => void }) {

  const [open, setOpen] = useState(false);
  const [last4, setLast4] = useState("");
  const [cropped, setCropped] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setLast4("");
    setCropped(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  const handleFile = async (f: File | null) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast.error("শুধু ছবি বাছুন");
      return;
    }
    setProcessing(true);
    try {
      const { blob } = await smartCropPortrait(f);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setCropped(blob);
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (e: any) {
      toast.error(e?.message || "ছবি প্রস্তুত করা যায়নি");
    } finally {
      setProcessing(false);
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!cropped) throw new Error("ছবি বাছুন");
      if (!/^[0-9]{4}$/.test(last4)) throw new Error("৪ ডিজিট দিন");
      const buf = new Uint8Array(await cropped.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.byteLength; i++) bin += String.fromCharCode(buf[i]);
      const base64 = btoa(bin);
      return await updatePublicProfilePhoto({
        data: { memberId, token, last4, fileBase64: base64, contentType: "image/jpeg", ext: "jpg" },
      });
    },
    onSuccess: (res) => {
      toast.success("ছবি আপডেট হয়েছে");
      onUpdated(res.photo_signed_url);
      setOpen(false);
      reset();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground shadow ring-2 ring-white dark:ring-zinc-900"
          aria-label="ছবি পরিবর্তন"
        >
          <Camera className="h-4 w-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader><DialogTitle>প্রফাইল ছবি পরিবর্তন</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="mx-auto grid h-28 w-28 place-items-center overflow-hidden rounded-full bg-accent ring-2 ring-primary/30"
          >
            {processing ? (
              <span className="text-[11px] text-muted-foreground">প্রস্তুত হচ্ছে…</span>
            ) : previewUrl ? (
              <img src={previewUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <Camera className="h-7 w-7 text-muted-foreground" />
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
            />
          </button>
          <p className="text-center text-[11px] text-muted-foreground">
            যেকোনো সাইজের ছবি আপলোড করুন — মুখ ও বডি স্বয়ংক্রিয়ভাবে ক্রপ হয়ে যাবে।
          </p>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              ফোন নম্বরের শেষ ৪ ডিজিট
              {phoneMasked && <span className="ml-1 font-mono text-foreground/70">({toBn(phoneMasked)})</span>}
            </label>
            <Input
              inputMode="numeric"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
              placeholder="যেমন: ৪৫৬৭"
              className="text-center font-mono text-lg tracking-[0.5em]"
            />
          </div>
          <Button
            onClick={() => save.mutate()}
            disabled={save.isPending || !cropped || last4.length !== 4 || processing}
            className="w-full"
          >
            {save.isPending ? "আপলোড হচ্ছে…" : "সংরক্ষণ"}
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">
            শুধু সদস্য নিজেই (যার ফোন নম্বরের শেষ ৪ ডিজিট মেলে) ছবি পরিবর্তন করতে পারবেন।
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type AccKind = "bkash" | "nagad" | "rocket" | "upay" | "bank";

function AddAccountDialog({
  memberId, token, phoneMasked, onAdded,
}: { memberId: string; token: string; phoneMasked: string | null; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<AccKind>("bkash");
  const [acc, setAcc] = useState("");
  const [holder, setHolder] = useState("");
  const [bank, setBank] = useState("");
  const [branch, setBranch] = useState("");
  const [last4, setLast4] = useState("");

  const reset = () => {
    setKind("bkash"); setAcc(""); setHolder(""); setBank(""); setBranch(""); setLast4("");
  };

  const add = useMutation({
    mutationFn: async () => {
      return await addPublicMemberAccount({
        data: {
          memberId, token, last4,
          kind, account_number: acc.trim(),
          account_holder: holder.trim() || null,
          bank_name: kind === "bank" ? bank.trim() : null,
          branch: kind === "bank" ? (branch.trim() || null) : null,
        },
      });
    },
    onSuccess: () => {
      toast.success("একাউন্ট যোগ হয়েছে");
      setOpen(false);
      reset();
      onAdded();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canSubmit =
    /^[0-9]{4}$/.test(last4) &&
    acc.trim().length >= 4 &&
    (kind !== "bank" || bank.trim().length > 0);

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs">
          <Plus className="h-3.5 w-3.5" /> যোগ
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader><DialogTitle>পেমেন্ট একাউন্ট যোগ করুন</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">ধরন</label>
            <Select value={kind} onValueChange={(v) => setKind(v as AccKind)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="bkash">bKash</SelectItem>
                <SelectItem value="nagad">Nagad</SelectItem>
                <SelectItem value="rocket">Rocket</SelectItem>
                <SelectItem value="upay">Upay</SelectItem>
                <SelectItem value="bank">Bank Account</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {kind === "bank" && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">ব্যাংকের নাম</label>
                <Select value={bank} onValueChange={setBank}>
                  <SelectTrigger><SelectValue placeholder="বাছুন" /></SelectTrigger>
                  <SelectContent className="max-h-72">
                    {BD_BANKS.map((b) => (
                      <SelectItem key={b} value={b}>{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">ব্রাঞ্চ (ঐচ্ছিক)</label>
                <Input value={branch} onChange={(e) => setBranch(e.target.value)} maxLength={120} />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              {kind === "bank" ? "একাউন্ট নম্বর" : "মোবাইল/একাউন্ট নম্বর"}
            </label>
            <Input
              value={acc}
              onChange={(e) => setAcc(e.target.value.replace(/[^0-9A-Za-z-]/g, "").slice(0, 40))}
              inputMode={kind === "bank" ? "text" : "numeric"}
              className="font-mono"
              maxLength={40}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">নাম (একাউন্ট হোল্ডার)</label>
            <Input value={holder} onChange={(e) => setHolder(e.target.value)} maxLength={120} />
          </div>

          <div className="space-y-1.5 rounded-xl border border-dashed bg-card/50 p-3">
            <label className="text-xs font-medium text-muted-foreground">
              ফোন নম্বরের শেষ ৪ ডিজিট দিয়ে ভেরিফাই করুন
              {phoneMasked && <span className="ml-1 font-mono text-foreground/70">({toBn(phoneMasked)})</span>}
            </label>
            <Input
              inputMode="numeric"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
              placeholder="যেমন: ৪৫৬৭"
              className="text-center font-mono text-lg tracking-[0.5em]"
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => add.mutate()} disabled={!canSubmit || add.isPending} className="w-full">
            {add.isPending ? "সংরক্ষণ হচ্ছে…" : "যোগ করুন"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteAccountButton({
  memberId, token, phoneMasked, accountId, onDeleted,
}: { memberId: string; token: string; phoneMasked: string | null; accountId: string; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [last4, setLast4] = useState("");

  const del = useMutation({
    mutationFn: async () => {
      return await deletePublicMemberAccount({ data: { memberId, token, last4, accountId } });
    },
    onSuccess: () => {
      toast.success("একাউন্ট মুছে ফেলা হয়েছে");
      setOpen(false);
      setLast4("");
      onDeleted();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setLast4(""); }}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="shrink-0 rounded-full p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label="মুছে ফেলুন"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-xs rounded-3xl">
        <DialogHeader><DialogTitle>একাউন্ট মুছে ফেলুন</DialogTitle></DialogHeader>
        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">
            ফোন নম্বরের শেষ ৪ ডিজিট
            {phoneMasked && <span className="ml-1 font-mono text-foreground/70">({toBn(phoneMasked)})</span>}
          </label>
          <Input
            inputMode="numeric"
            maxLength={4}
            value={last4}
            onChange={(e) => setLast4(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
            className="text-center font-mono text-lg tracking-[0.5em]"
          />
        </div>
        <DialogFooter>
          <Button
            variant="destructive"
            disabled={last4.length !== 4 || del.isPending}
            onClick={() => del.mutate()}
            className="w-full"
          >
            {del.isPending ? "মুছছে…" : "মুছে ফেলুন"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
