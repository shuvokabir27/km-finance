import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { MemberAvatar } from "@/components/member-avatar";
import { VerifiedBadge } from "@/components/verified-badge";
import { bnDate, toBn } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Search, ShieldCheck, ExternalLink, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/verify")({
  head: () => ({ meta: [{ title: "সদস্য ভেরিফাই · Kuakata Multimedia Finance" }] }),
  component: VerifyPage,
});

type Row = {
  id: string;
  name: string;
  role: string | null;
  type: "daily" | "monthly";
  photo_url: string | null;
  is_verified: boolean;
  verified_at: string | null;
};

type Filter = "all" | "verified" | "pending";

function VerifyPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ["verify-members"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("members")
        .select("id, name, role, type, photo_url, is_verified, verified_at")
        .order("name");
      if (error) throw error;
      return (data ?? []) as Row[];
    },
    retry: false,
  });

  const toggle = useMutation({
    mutationFn: async ({ id, value }: { id: string; value: boolean }) => {
      const { error } = await supabase
        .from("members")
        .update({ is_verified: value, verified_at: value ? new Date().toISOString() : null })
        .eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, value }) => {
      await qc.cancelQueries({ queryKey: ["verify-members"] });
      const prev = qc.getQueryData<Row[]>(["verify-members"]);
      qc.setQueryData<Row[]>(["verify-members"], (old) =>
        (old ?? []).map((r) => (r.id === id ? { ...r, is_verified: value, verified_at: value ? new Date().toISOString() : null } : r)),
      );
      return { prev };
    },
    onError: (e: Error, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["verify-members"], ctx.prev);
      toast.error(e.message);
    },
    onSuccess: (_d, { id, value }) => {
      const name = rows.find((r) => r.id === id)?.name ?? "সদস্য";
      toast.success(value ? `${name} — ভেরিফাইড ব্যাজ চালু হয়েছে` : `${name} — ভেরিফাইড ব্যাজ বন্ধ হয়েছে`);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["verify-members"] }),
  });

  const verifiedCount = rows.filter((r) => r.is_verified).length;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "verified" && !r.is_verified) return false;
      if (filter === "pending" && r.is_verified) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || (r.role ?? "").toLowerCase().includes(q);
    });
  }, [rows, search, filter]);

  const missingColumn = error && /is_verified|verified_at/.test((error as Error).message);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/25">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">সদস্য ভেরিফাই</h1>
          <p className="text-sm text-muted-foreground">
            ভেরিফাই করা সদস্য নিজের প্রোফাইলে নামের পাশে নীল ব্যাজ দেখতে পাবে
          </p>
        </div>
      </div>

      {missingColumn ? (
        <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <div className="font-semibold">ডাটাবেস আপডেট দরকার</div>
            <p className="mt-1 text-xs">
              Supabase SQL Editor-এ <code className="rounded bg-amber-100 px-1 dark:bg-amber-900">supabase/migrations/20261202120000_member_verification.sql</code> ফাইলের SQL চালান, তারপর পেজ রিফ্রেশ করুন।
            </p>
          </div>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">{(error as Error).message}</div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="মোট সদস্য" value={toBn(rows.length)} />
            <StatTile label="ভেরিফাইড" value={toBn(verifiedCount)} tone="sky" />
            <StatTile label="বাকি" value={toBn(rows.length - verifiedCount)} tone="amber" />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম বা পদবি দিয়ে খুঁজুন…"
                className="pl-9"
              />
            </div>
            <div className="grid grid-cols-3 gap-0.5 rounded-xl bg-muted p-0.5 sm:w-72">
              {([["all", "সব"], ["verified", "ভেরিফাইড"], ["pending", "বাকি"]] as const).map(([k, l]) => (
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

          {isLoading ? (
            <div className="grid place-items-center py-10">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">কোনো সদস্য পাওয়া যায়নি</div>
          ) : (
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {filtered.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                  <MemberAvatar name={m.name} photoUrl={m.photo_url} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-sm font-semibold">{m.name}</span>
                      {m.is_verified && <VerifiedBadge className="h-4 w-4" />}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                      {m.role && <span>{m.role}</span>}
                      <span>{m.type === "daily" ? "দৈনিক" : "মাসিক"}</span>
                      {m.is_verified && m.verified_at && <span className="text-sky-600 dark:text-sky-400">ভেরিফাই: {bnDate(m.verified_at)}</span>}
                    </div>
                  </div>
                  <Link
                    to="/p/$memberId"
                    params={{ memberId: m.id }}
                    search={{ t: "" }}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    aria-label="প্রোফাইল দেখুন"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                  <VerifySwitch
                    checked={m.is_verified}
                    onChange={(v) => toggle.mutate({ id: m.id, value: v })}
                    label={`${m.name} ভেরিফাই`}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function StatTile({ label, value, tone }: { label: string; value: string; tone?: "sky" | "amber" }) {
  return (
    <div className="rounded-2xl border bg-card px-3 py-2.5 text-center">
      <div
        className={cn(
          "text-xl font-bold tabular-nums",
          tone === "sky" && "text-sky-600 dark:text-sky-400",
          tone === "amber" && "text-amber-600 dark:text-amber-400",
        )}
      >
        {value}
      </div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}

function VerifySwitch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition",
        checked
          ? "bg-sky-600 text-white shadow-sm hover:bg-sky-700"
          : "border bg-background text-muted-foreground hover:border-sky-300 hover:text-sky-700",
      )}
    >
      <ShieldCheck className="h-3.5 w-3.5" />
      {checked ? "ভেরিফাইড" : "ভেরিফাই করুন"}
    </button>
  );
}
