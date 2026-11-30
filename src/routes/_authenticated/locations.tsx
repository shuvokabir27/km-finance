import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { bnDate, toBn } from "@/lib/format";
import { MapPin, Pencil, Search, Clapperboard, ChevronDown, Save, Merge } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/locations")({
  head: () => ({ meta: [{ title: "লোকেশন · Kuakata Multimedia Finance" }] }),
  component: LocationsPage,
});

type ShootRow = { id: string; name: string; shoot_date: string; location: string | null; channel: string | null };

type LocationGroup = {
  key: string; // trimmed + lowercase
  name: string; // সবচেয়ে বেশি ব্যবহৃত বানান
  variants: string[]; // ডাটাবেসে থাকা সব আসল মান (স্পেস/কেস ভিন্ন হতে পারে)
  shootings: ShootRow[];
  lastDate: string;
};

const norm = (s: string) => s.trim().toLowerCase();

function LocationsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [editing, setEditing] = useState<LocationGroup | null>(null);
  const [newName, setNewName] = useState("");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["locations-page-shootings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shootings")
        .select("id, name, shoot_date, location, channel")
        .not("location", "is", null)
        .order("shoot_date", { ascending: false })
        .limit(5000);
      if (error) throw error;
      return (data ?? []) as ShootRow[];
    },
  });

  const groups = useMemo(() => {
    const map = new Map<string, { variants: Map<string, number>; shootings: ShootRow[] }>();
    for (const r of rows) {
      const raw = r.location ?? "";
      if (!raw.trim()) continue;
      const k = norm(raw);
      let g = map.get(k);
      if (!g) map.set(k, (g = { variants: new Map(), shootings: [] }));
      g.variants.set(raw, (g.variants.get(raw) ?? 0) + 1);
      g.shootings.push(r);
    }
    const out: LocationGroup[] = [];
    for (const [key, g] of map) {
      const name = [...g.variants.entries()].sort((a, b) => b[1] - a[1])[0][0].trim();
      out.push({
        key,
        name,
        variants: [...g.variants.keys()],
        shootings: g.shootings,
        lastDate: g.shootings[0]?.shoot_date ?? "",
      });
    }
    return out.sort((a, b) => b.shootings.length - a.shootings.length || a.name.localeCompare(b.name));
  }, [rows]);

  const filtered = search.trim()
    ? groups.filter((g) => g.name.toLowerCase().includes(search.trim().toLowerCase()))
    : groups;

  const mergeTarget = editing && newName.trim() && norm(newName) !== editing.key
    ? groups.find((g) => g.key === norm(newName))
    : undefined;

  const rename = useMutation({
    mutationFn: async ({ group, to }: { group: LocationGroup; to: string }) => {
      const target = to.trim();
      if (!target) throw new Error("লোকেশনের নাম দিন");
      const { error } = await supabase
        .from("shootings")
        .update({ location: target })
        .in("location", group.variants);
      if (error) throw error;
      return { from: group.name, to: target, count: group.shootings.length };
    },
    onSuccess: ({ from, to, count }) => {
      qc.invalidateQueries({ queryKey: ["locations-page-shootings"] });
      qc.invalidateQueries({ queryKey: ["shooting-locations"] });
      qc.invalidateQueries({ queryKey: ["shootings"] });
      qc.invalidateQueries({ queryKey: ["calendar-shootings"] });
      toast.success(`“${from}” → “${to}” (${toBn(count)} টি শুটিং আপডেট হয়েছে)`);
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openEdit = (g: LocationGroup) => {
    setEditing(g);
    setNewName(g.name);
  };

  const totalShootings = groups.reduce((s, g) => s + g.shootings.length, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/25">
          <MapPin className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">লোকেশন</h1>
          <p className="text-sm text-muted-foreground">
            মোট {toBn(groups.length)} টি লোকেশন · {toBn(totalShootings)} টি শুটিং
          </p>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="লোকেশন খুঁজুন…"
          className="pl-9"
        />
      </div>

      <p className="rounded-xl bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
        শুটিং তৈরির সময় নতুন লোকেশন লিখলে সেটা এখানে চলে আসবে। একই জায়গার ভিন্ন বানান থাকলে (যেমন “Kuakata” ও “কুয়াকাটা”) এডিট করে একটা নাম দিন — দুটো একত্রিত হয়ে যাবে।
      </p>

      {isLoading ? (
        <div className="py-10 text-center text-sm text-muted-foreground">লোড হচ্ছে…</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-8 text-center">
          <MapPin className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {groups.length === 0 ? "এখনো কোনো লোকেশন নেই" : "কোনো মিল পাওয়া যায়নি"}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((g) => {
            const isOpen = openKey === g.key;
            return (
              <div key={g.key} className="overflow-hidden rounded-2xl border bg-card">
                <div className="flex items-center gap-3 p-3">
                  <button
                    type="button"
                    onClick={() => setOpenKey(isOpen ? null : g.key)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <MapPin className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{g.name}</div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {toBn(g.shootings.length)} টি শুটিং · শেষ: {g.lastDate ? bnDate(g.lastDate) : "—"}
                      </div>
                    </div>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(g)}
                    aria-label="লোকেশন এডিট"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border text-muted-foreground transition hover:border-primary hover:text-primary"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
                {isOpen && (
                  <ul className="space-y-1 border-t bg-muted/20 px-3 py-2">
                    {g.shootings.map((s) => (
                      <li key={s.id} className="flex items-center gap-2 rounded-lg bg-card px-2.5 py-1.5 text-xs">
                        <Clapperboard className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
                        {s.channel && <span className="hidden truncate text-muted-foreground sm:inline">{s.channel}</span>}
                        <span className="shrink-0 text-muted-foreground">{bnDate(s.shoot_date)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-sm" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4" /> লোকেশন এডিট
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                বর্তমান নাম: <span className="font-semibold text-foreground">{editing.name}</span> ·{" "}
                {toBn(editing.shootings.length)} টি শুটিংয়ে ব্যবহৃত
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">নতুন নাম</label>
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="লোকেশনের নাম"
                  autoFocus
                />
              </div>
              {mergeTarget && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <Merge className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    “{mergeTarget.name}” নামে আরেকটা লোকেশন আছে ({toBn(mergeTarget.shootings.length)} টি শুটিং)। সেভ করলে দুটো একত্রিত হয়ে যাবে।
                  </span>
                </div>
              )}
              <p className="text-[11px] text-muted-foreground">
                এই লোকেশনের সব শুটিংয়ে নতুন নামটি বসে যাবে।
              </p>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} disabled={rename.isPending}>
              বাতিল
            </Button>
            <Button
              onClick={() => editing && rename.mutate({ group: editing, to: mergeTarget ? mergeTarget.name : newName })}
              disabled={!editing || !newName.trim() || newName.trim() === editing.name || rename.isPending}
              className="gap-1.5"
            >
              <Save className="h-4 w-4" />
              {rename.isPending ? "সেভ হচ্ছে…" : mergeTarget ? "একত্রিত করুন" : "সেভ করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
