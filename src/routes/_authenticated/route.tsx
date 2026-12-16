import { createFileRoute, Outlet, redirect, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Users, CalendarCheck, BadgeDollarSign, LogOut, LayoutDashboard, Clapperboard, Settings as SettingsIcon, UserSearch, MoreHorizontal, MessageSquare, Tv, FileText, PartyPopper, Wallet, Handshake, Search, Bell, User, MapPin, ShieldCheck, UploadCloud } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { toast } from "sonner";
import { InstallAppButton } from "@/components/install-app-button";
import { PullToRefresh } from "@/components/pull-to-refresh";
import { SettingsDialog } from "@/components/settings-dialog";
import { GlobalSearchDialog } from "@/components/global-search-dialog";
import { TopScrollingTicker } from "@/components/top-scrolling-ticker";
import { QuickDuePaymentDialog } from "@/components/quick-due-payment-dialog";
import kmLogo from "@/assets/km-logo.png";
import { clearIdleActivity, isIdleExpired, useIdleLogout } from "@/hooks/use-idle-logout";

const IDLE_LOGOUT_MSG = "৫ মিনিট কোনো কাজ না করায় অটো লগআউট হয়েছে";



export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: data.user.id,
      _role: "admin",
    });
    if (!isAdmin) {
      await supabase.auth.signOut();
      throw redirect({ to: "/auth", search: { denied: "1" } });
    }
    // ট্যাব বন্ধ/নিষ্ক্রিয় অবস্থায় ৫ মিনিট পার হলে আবার লগইন করতে হবে
    if (isIdleExpired(data.user)) {
      clearIdleActivity();
      await supabase.auth.signOut();
      toast.info(IDLE_LOGOUT_MSG);
      throw redirect({ to: "/auth" });
    }
    return { user: data.user };
  },
  component: AuthedLayout,
});

const NAV = [
  { to: "/dashboard", label: "ড্যাশবোর্ড", icon: LayoutDashboard },
  { to: "/attendance", label: "হাজিরা", icon: CalendarCheck },
  { to: "/shootings", label: "শুটিং তৈরি", icon: Clapperboard },
] as const;

const MORE_NAV = [
  { to: "/members", label: "সদস্য", icon: Users },
  { to: "/payments", label: "পেমেন্ট হিসাব", icon: BadgeDollarSign },
  { to: "/client-dues", label: "ক্লায়েন্ট হিসাব", icon: Wallet },
  { to: "/shared-channels", label: "শেয়ার চ্যানেল", icon: Handshake },
  { to: "/uploads", label: "নাটক আপলোড", icon: UploadCloud },
  { to: "/locations", label: "লোকেশন", icon: MapPin },
  { to: "/verify", label: "সদস্য ভেরিফাই", icon: ShieldCheck },
  { to: "/reports", label: "রিপোর্টস", icon: FileText },
  { to: "/account-check", label: "একাউন্ট চেকিং", icon: UserSearch },
  { to: "/sms", label: "SMS", icon: MessageSquare },
  { to: "/directory", label: "ক্লায়েন্ট সাপোর্ট", icon: Tv },
  { to: "/congrats", label: "অভিনন্দন কার্ড", icon: PartyPopper },
] as const;

const PAGE_ANIM: Record<string, string> = {
  "/dashboard": "page-anim-zoom",
  "/members": "page-anim-slide-right",
  "/attendance": "page-anim-slide-up",
  "/shootings": "page-anim-flip",
  "/payments": "page-anim-slide-left",
  "/account-check": "page-anim-blur",
  "/sms": "page-anim-slide-up",
  "/directory": "page-anim-slide-right",
};

function pageAnimClass(pathname: string) {
  return PAGE_ANIM[pathname] ?? "page-anim-blur";
}

function AuthedLayout() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  Route.useRouteContext();
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [duePayOpen, setDuePayOpen] = useState(false);

  useIdleLogout((reason) => {
    if (reason === "idle") toast.info(IDLE_LOGOUT_MSG);
    navigate({ to: "/auth" });
  });

  const logout = async () => {
    clearIdleActivity();
    await supabase.auth.signOut();
    toast.success("লগআউট হয়েছে");
    navigate({ to: "/auth" });
  };

  const ALL_NAV = [...NAV, ...MORE_NAV];

  return (
    <div className="lg:flex lg:min-h-dvh lg:bg-background">
      {/* Desktop sidebar with Cinema Studio Red styling */}
      <aside className="hero-gradient sticky top-0 hidden h-dvh w-64 shrink-0 flex-col text-white lg:flex xl:w-72 shadow-xl z-20">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
          <img
            src={kmLogo}
            alt="Kuakata Multimedia"
            className="h-11 w-11 shrink-0 rounded-2xl bg-white/95 p-1 object-contain shadow-sm"
          />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-base font-black tracking-tight">Kuakata Multimedia</div>
            <div className="truncate text-[10px] uppercase tracking-wider text-white/80 font-medium">Create · Produce · Inspire</div>
          </div>
        </div>

        {/* Quick Due Payment Action Button in Desktop Sidebar */}
        <div className="px-3 pt-3 pb-1">
          <button
            type="button"
            onClick={() => setDuePayOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white/15 hover:bg-white text-white hover:text-primary px-3.5 py-2.5 text-xs font-bold shadow-sm transition hover:scale-[1.02] active:scale-95 cursor-pointer backdrop-blur-xs border border-white/20"
          >
            <Wallet className="h-4 w-4 shrink-0" />
            <span className="truncate">বকেয়া পেমেন্ট দিন</span>
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {ALL_NAV.map(({ to, label, icon: Icon }) => {
            const active = pathname === to;
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition-all ${
                  active
                    ? "bg-white text-primary shadow-md font-bold scale-[1.02]"
                    : "text-white/85 hover:bg-white/15 hover:text-white"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-primary" : ""}`} />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Silhouette Cameraman Artwork & Footer */}
        <div className="mt-auto border-t border-white/15 bg-black/10 px-4 pt-3 pb-2 text-center select-none">
          <div className="mb-2 flex justify-center opacity-40">
            <svg viewBox="0 0 160 65" className="h-12 w-28 text-white fill-current" aria-hidden="true">
              {/* Palm tree */}
              <path d="M22 65 Q25 40 23 20 Q21 12 32 8 Q25 16 26 28 Q26 48 24 65 Z" />
              <path d="M23 20 Q10 16 0 22 Q12 20 23 20 Z" />
              <path d="M23 20 Q19 8 12 4 Q20 12 23 20 Z" />
              <path d="M23 20 Q32 8 40 6 Q32 14 23 20 Z" />
              <path d="M23 20 Q36 17 48 24 Q34 21 23 20 Z" />
              {/* Tripod legs */}
              <line x1="105" y1="35" x2="88" y2="65" stroke="currentColor" strokeWidth="2" />
              <line x1="105" y1="35" x2="105" y2="65" stroke="currentColor" strokeWidth="2" />
              <line x1="105" y1="35" x2="122" y2="65" stroke="currentColor" strokeWidth="2" />
              {/* Camera head & lens */}
              <rect x="96" y="27" width="18" height="10" rx="2" />
              <polygon points="114,29 123,26 123,38 114,35" />
              {/* Videographer */}
              <circle cx="87" cy="27" r="5" />
              <path d="M83 34 Q87 32 91 34 L93 50 L84 50 Z" />
              <line x1="89" y1="35" x2="98" y2="32" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
          <p className="text-[10px] font-medium text-white/75">© 2026 Kuakata Multimedia™</p>
          <p className="text-[9px] text-white/50">All Rights Reserved</p>
        </div>

        <div className="flex items-center gap-1 border-t border-white/15 px-3 py-2.5 bg-black/15">
          <InstallAppButton />
          <SettingsDialog
            trigger={
              <button
                className="grid h-9 w-9 place-items-center rounded-xl text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                aria-label="সেটিংস"
              >
                <SettingsIcon className="h-4 w-4" />
              </button>
            }
          />
          <button
            onClick={logout}
            className="ml-auto flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            লগআউট
          </button>
        </div>
      </aside>

      <div className="app-shell flex min-w-0 flex-col lg:flex-1">
        <PullToRefresh />

        {/* Desktop Top Header Bar matching the design */}
        <header className="sticky top-0 z-30 hidden lg:flex items-center justify-between border-b border-border/70 bg-card/90 px-6 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="group flex items-center justify-between w-full rounded-full border border-border/80 bg-muted/40 py-2 pl-3.5 pr-3 text-xs text-muted-foreground hover:bg-muted/70 hover:border-primary/40 transition cursor-pointer shadow-2xs"
            >
              <div className="flex items-center gap-2.5 truncate">
                <Search className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                <span className="truncate">সদস্য, মোবাইল, পেমেন্ট টাকা বা শুটিং খুঁজুন...</span>
              </div>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded-md border border-border/70 bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground shadow-2xs shrink-0">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {/* Quick Due Payment Button on Desktop Header */}
            <button
              type="button"
              onClick={() => setDuePayOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 text-xs font-bold shadow-2xs transition hover:scale-[1.02] active:scale-95 cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>বকেয়া পেমেন্ট</span>
            </button>

            {/* Notification Bell */}
            <button
              type="button"
              className="relative grid h-9 w-9 place-items-center rounded-full border border-border/80 bg-card text-foreground hover:bg-muted transition shadow-2xs"
              title="বিজ্ঞপ্তি"
              aria-label="বিজ্ঞপ্তি"
            >
              <Bell className="h-4 w-4 text-muted-foreground" />
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white shadow-xs">
                ৩
              </span>
            </button>

            {/* Admin Profile Pill */}
            <div className="flex items-center gap-2.5 rounded-full border border-border/80 bg-card pl-1.5 pr-3.5 py-1 shadow-2xs">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-tr from-primary to-rose-500 text-white font-bold text-xs shadow-xs">
                <span>KH</span>
              </div>
              <div className="leading-tight text-left">
                <div className="text-xs font-bold text-foreground">Kabir Hossen Shuvo</div>
                <div className="flex items-center gap-1 text-[10px] text-emerald-600 font-semibold">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Admin
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Mobile header */}
        <header
          className="hero-gradient z-10 border-b border-white/10 text-white shadow-sm lg:hidden"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 min-[700px]:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={kmLogo}
                alt="Kuakata Multimedia"
                className="h-10 w-10 shrink-0 rounded-xl bg-white/95 p-1 object-contain shadow-sm"
              />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[15px] font-bold text-white">Kuakata Multimedia</div>
                <div className="truncate text-[10px] text-white/80 uppercase font-medium">Create · Produce · Inspire</div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="grid h-10 w-10 place-items-center rounded-2xl text-white/85 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
                aria-label="অনুসন্ধান"
                title="সার্চ করুন"
              >
                <Search className="h-[18px] w-[18px]" />
              </button>
              <InstallAppButton />
              <SettingsDialog
                trigger={
                  <button
                    className="grid h-10 w-10 place-items-center rounded-2xl text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                    aria-label="সেটিংস"
                  >
                    <SettingsIcon className="h-[18px] w-[18px]" />
                  </button>
                }
              />
              <button
                onClick={logout}
                className="grid h-10 w-10 place-items-center rounded-2xl text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                aria-label="লগআউট"
              >
                <LogOut className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        </header>

      {/* Top Scrolling Live Updates Marquee Ticker hidden as requested */}

      <main className="flex-1 px-5 pb-24 pt-5 min-[700px]:px-8 min-[700px]:pt-7 lg:px-10 xl:px-12">
        <div key={pathname} className={`mx-auto w-full max-w-7xl ${pageAnimClass(pathname)}`}>
          <Outlet />
        </div>
      </main>

      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center"
      >
        <nav
          className="hero-gradient pointer-events-auto w-full max-w-md border-t border-white/15 text-white shadow-[0_-4px_16px_-4px_rgba(0,0,0,0.2)] min-[700px]:max-w-[calc(100%-3rem)] min-[700px]:rounded-t-2xl lg:hidden"
          style={{ paddingBottom: "max(0.25rem, env(safe-area-inset-bottom))" }}
        >
          <div className="grid grid-cols-5 px-1 py-1">
            {/* 1. ড্যাশবোর্ড */}
            <Link
              to="/dashboard"
              className="group flex flex-col items-center gap-0.5 py-1.5"
            >
              <span
                className={`grid h-7 w-10 place-items-center rounded-full transition-colors ${
                  pathname === "/dashboard" ? "bg-white text-primary shadow-sm" : "text-white/75"
                }`}
              >
                <LayoutDashboard className={`h-[15px] w-[15px] ${pathname === "/dashboard" ? "stroke-[2.4]" : ""}`} />
              </span>
              <span
                className={`text-[10px] font-medium transition-colors ${
                  pathname === "/dashboard" ? "text-white font-bold" : "text-white/75"
                }`}
              >
                ড্যাশবোর্ড
              </span>
            </Link>

            {/* 2. হাজিরা */}
            <Link
              to="/attendance"
              className="group flex flex-col items-center gap-0.5 py-1.5"
            >
              <span
                className={`grid h-7 w-10 place-items-center rounded-full transition-colors ${
                  pathname === "/attendance" ? "bg-white text-primary shadow-sm" : "text-white/75"
                }`}
              >
                <CalendarCheck className={`h-[15px] w-[15px] ${pathname === "/attendance" ? "stroke-[2.4]" : ""}`} />
              </span>
              <span
                className={`text-[10px] font-medium transition-colors ${
                  pathname === "/attendance" ? "text-white font-bold" : "text-white/75"
                }`}
              >
                হাজিরা
              </span>
            </Link>

            {/* 3. বকেয়া পেমেন্ট (সরাসরি কুইক পেমেন্ট ডায়ালগ ওপেন হবে) */}
            <button
              type="button"
              onClick={() => setDuePayOpen(true)}
              className="group flex flex-col items-center gap-0.5 py-1.5 cursor-pointer"
            >
              <span className="grid h-7 w-10 place-items-center rounded-full transition-colors bg-white/20 text-white group-hover:bg-white group-hover:text-primary group-active:scale-95 shadow-2xs">
                <Wallet className="h-[15px] w-[15px]" />
              </span>
              <span className="text-[10px] font-bold transition-colors text-white truncate max-w-[64px]">
                বকেয়া
              </span>
            </button>

            {/* 4. শুটিং তৈরি */}
            <Link
              to="/shootings"
              className="group flex flex-col items-center gap-0.5 py-1.5"
            >
              <span
                className={`grid h-7 w-10 place-items-center rounded-full transition-colors ${
                  pathname === "/shootings" ? "bg-white text-primary shadow-sm" : "text-white/75"
                }`}
              >
                <Clapperboard className={`h-[15px] w-[15px] ${pathname === "/shootings" ? "stroke-[2.4]" : ""}`} />
              </span>
              <span
                className={`text-[10px] font-medium transition-colors ${
                  pathname === "/shootings" ? "text-white font-bold" : "text-white/75"
                }`}
              >
                শুটিং তৈরি
              </span>
            </Link>

            {/* 5. আরও */}
            <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
              <SheetTrigger asChild>
                <button type="button" className="group flex flex-col items-center gap-0.5 py-1.5 cursor-pointer">
                  <span
                    className={`grid h-7 w-10 place-items-center rounded-full transition-colors ${
                      MORE_NAV.some((n) => n.to === pathname)
                        ? "bg-white text-primary shadow-sm"
                        : "text-white/75"
                    }`}
                  >
                    <MoreHorizontal className="h-[15px] w-[15px]" />
                  </span>
                  <span
                    className={`text-[10px] font-medium transition-colors ${
                      MORE_NAV.some((n) => n.to === pathname) ? "text-white font-bold" : "text-white/75"
                    }`}
                  >
                    আরও
                  </span>
                </button>
              </SheetTrigger>
              <SheetContent
                side="bottom"
                className="left-1/2 top-1/2 bottom-auto right-auto h-auto w-[92%] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-3xl border-white/30 bg-white/20 p-6 shadow-2xl backdrop-blur-2xl sm:max-w-md dark:bg-white/10"
                // বাইরে ক্লিক করলে মেনু বন্ধ হবে না — শুধু ✕ বাটন বা কোনো অপশনে চাপ দিলে বন্ধ হবে
                onInteractOutside={(e) => e.preventDefault()}
              >
                <SheetHeader>
                  <SheetTitle className="more-menu-title">আরও মেনু</SheetTitle>
                </SheetHeader>

                {/* Quick Due Payment Action in More Menu */}
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      setDuePayOpen(true);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white py-2.5 px-4 text-xs font-bold shadow-md transition hover:scale-[1.02] active:scale-95 cursor-pointer"
                  >
                    <Wallet className="h-4 w-4" />
                    <span>দ্রুত বকেয়া পেমেন্ট দিন</span>
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3 pb-4">
                  {MORE_NAV.map(({ to, label, icon: Icon }, i) => {
                    const active = pathname === to;
                    return (
                      <Link
                        key={to}
                        to={to}
                        onClick={() => setMoreOpen(false)}
                        style={{ animationDelay: `${i * 80}ms` }}
                        className={`more-menu-item flex flex-col items-center gap-2 rounded-2xl border border-white/40 bg-white/30 p-4 shadow-lg backdrop-blur-xl transition hover:scale-105 hover:bg-white/40 hover:shadow-xl active:scale-95 dark:bg-white/10 ${
                          active ? "ring-2 ring-primary text-primary" : ""
                        }`}
                      >
                        <span className="more-menu-icon grid h-11 w-11 place-items-center rounded-2xl bg-white/40 text-primary shadow-inner backdrop-blur-xl">
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="text-center text-xs font-semibold">{label}</span>
                      </Link>
                    );
                  })}
                </div>
              </SheetContent>

            </Sheet>
          </div>
        </nav>
      </div>

      {/* Global Quick Due Payment Dialog */}
      <QuickDuePaymentDialog open={duePayOpen} onOpenChange={setDuePayOpen} />

      {/* Global Search Dialog (Search members by name, phone, rate; payments by amount/note; shootings by name/channel) */}
      <GlobalSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
      </div>
    </div>

  );
}
