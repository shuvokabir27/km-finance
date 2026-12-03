import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Tv, UserCog, Calendar, Clapperboard, ChevronRight, Search, Plus, Merge, Check, UserPlus, Loader2, Sparkles } from "lucide-react";
import { MemberAvatar, MEMBER_PHOTO_BUCKET } from "@/components/member-avatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toBn, bnDate, taka } from "@/lib/format";
import { BrandAvatar, BrandImageUpload, ChannelChip, DirectorChip, fileToDataUrl, useChannels, useDirectors } from "@/lib/brand";

export const Route = createFileRoute("/_authenticated/directory")({
  component: DirectoryPage,
});

type Shooting = {
  id: string;
  name: string;
  shoot_date: string;
  location: string | null;
  director: string | null;
  channel: string | null;
};

type Summary = {
  present_count: number;
  attendance_cost: number;
  extra_cost: number;
  total_cost: number;
};

function DirectoryPage() {
  const [tab, setTab] = useState<"channel" | "director">("channel");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const { data: shootings = [], isLoading } = useQuery({
    queryKey: ["shootings", "directory"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shootings")
        .select("id, name, shoot_date, location, director, channel")
        .order("shoot_date", { ascending: false });
      if (error) throw error;
      return data as Shooting[];
    },
  });

  const { data: channels = [] } = useChannels();
  const { data: directors = [] } = useDirectors();

  // Group shootings & merge with registered channels/directors (even if no shootings yet)
  const groups = useMemo(() => {
    const map = new Map<string, Shooting[]>();
    for (const s of shootings) {
      const key = (tab === "channel" ? s.channel : s.director)?.trim();
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    const registered = tab === "channel" ? channels.map((c) => c.name) : directors.map((d) => d.name);
    for (const n of registered) if (!map.has(n)) map.set(n, []);
    return [...map.entries()]
      .map(([name, items]) => ({ name, items }))
      .sort((a, b) => a.name.localeCompare(b.name, "bn"));
  }, [shootings, tab, channels, directors]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => g.name.toLowerCase().includes(q));
  }, [groups, query]);

  const selectedItems = selected
    ? groups.find((g) => g.name === selected)?.items ?? []
    : [];

  const selectedRecord = selected
    ? tab === "channel"
      ? channels.find((c) => c.name === selected)
      : directors.find((d) => d.name === selected)
    : null;
  const selectedImage =
    selectedRecord && "logo_url" in selectedRecord
      ? selectedRecord.logo_url
      : selectedRecord && "photo_url" in selectedRecord
      ? selectedRecord.photo_url
      : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">ডিরেক্টরি</h1>
        <p className="text-sm text-muted-foreground">
          চ্যানেল ও পরিচালকদের কাজের তালিকা
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-2xl border bg-card p-1">
        <button
          onClick={() => {
            setTab("channel");
            setSelected(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
            tab === "channel" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
          }`}
        >
          <Tv className="h-4 w-4" /> চ্যানেল
        </button>
        <button
          onClick={() => {
            setTab("director");
            setSelected(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
            tab === "director" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
          }`}
        >
          <UserCog className="h-4 w-4" /> পরিচালক
        </button>
      </div>

      {!selected && (
        <>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === "channel" ? "চ্যানেল খুঁজুন…" : "পরিচালক খুঁজুন…"}
                className="pl-9"
              />
            </div>
            <AddBrandDialog kind={tab} />
          </div>

          {isLoading && (
            <div className="py-10 text-center text-muted-foreground">লোড হচ্ছে…</div>
          )}

          {!isLoading && filtered.length === 0 && (
            <div className="rounded-2xl border border-dashed bg-card p-8 text-center">
              {tab === "channel" ? (
                <Tv className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
              ) : (
                <UserCog className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
              )}
              <p className="text-sm text-muted-foreground">
                কোনো {tab === "channel" ? "চ্যানেল" : "পরিচালক"} পাওয়া যায়নি
              </p>
            </div>
          )}

          <div className="space-y-2">
            {filtered.map((g) => {
              const rec =
                tab === "channel"
                  ? channels.find((c) => c.name === g.name)
                  : directors.find((d) => d.name === g.name);
              const img =
                rec && "logo_url" in rec
                  ? rec.logo_url
                  : rec && "photo_url" in rec
                  ? rec.photo_url
                  : null;
              return (
                <button
                  key={g.name}
                  onClick={() => setSelected(g.name)}
                  className="flex w-full items-center gap-3 rounded-2xl border bg-card p-4 text-left transition hover:bg-accent/40 active:scale-[0.99]"
                >
                  <BrandAvatar kind={tab} name={g.name} src={img} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{g.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {toBn(g.items.length)} টি শুটিং
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                </button>
              );
            })}
          </div>
        </>
      )}

      {selected && (
        <SelectedDetail
          name={selected}
          kind={tab}
          items={selectedItems}
          imageUrl={selectedImage}
          onBack={() => setSelected(null)}
          allGroups={groups}
          onRenamed={(n) => setSelected(n)}
        />
      )}
    </div>
  );
}

function SelectedDetail({
  name,
  kind,
  items,
  imageUrl,
  onBack,
  allGroups,
  onRenamed,
}: {
  name: string;
  kind: "channel" | "director";
  items: Shooting[];
  imageUrl: string | null | undefined;
  onBack: () => void;
  allGroups: { name: string; items: Shooting[] }[];
  onRenamed: (newName: string) => void;
}) {
  const ids = items.map((i) => i.id);

  const { data: summaries } = useQuery({
    queryKey: ["directory-summaries", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const out: Record<string, Summary> = {};
      await Promise.all(
        ids.map(async (id) => {
          const { data, error } = await supabase.rpc("shooting_summary", {
            _shooting_id: id,
          });
          if (error) return;
          const row = (data as Summary[] | null)?.[0];
          if (row) {
            out[id] = {
              present_count: Number(row.present_count ?? 0),
              attendance_cost: Number(row.attendance_cost ?? 0),
              extra_cost: Number(row.extra_cost ?? 0),
              total_cost: Number(row.total_cost ?? 0),
            };
          }
        }),
      );
      return out;
    },
  });

  const totalCost = Object.values(summaries ?? {}).reduce(
    (a, s) => a + (s.total_cost ?? 0),
    0,
  );

  return (
    <div className="space-y-3">
      <button
        onClick={onBack}
        className="text-xs font-medium text-primary hover:underline"
      >
        ← ফিরে যান
      </button>

      <div className="space-y-3 rounded-2xl border bg-card p-4">
        <div className="flex items-center gap-3">
          <BrandAvatar kind={kind} name={name} src={imageUrl} size={56} />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-muted-foreground">
              {kind === "channel" ? "চ্যানেল" : "পরিচালক"}
            </div>
            <div className="truncate text-lg font-bold">{name}</div>
          </div>
        </div>
        <BrandImageUpload kind={kind} name={name} currentUrl={imageUrl} size={64} />
        {kind === "director" && <DirectorMergeButton target={name} allGroups={allGroups} onRenamed={onRenamed} />}
        {kind === "channel" && <ChannelOwnershipToggle name={name} />}
        {kind === "channel" && <ChannelSharedToggle name={name} />}
      </div>

      <div className="rounded-2xl border bg-card p-3">
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-muted/40 p-2">
            <div className="text-[10.5px] text-muted-foreground">মোট শুটিং</div>
            <div className="text-sm font-semibold">{toBn(items.length)}</div>
          </div>
          <div className="rounded-xl bg-primary/10 p-2">
            <div className="text-[10.5px] text-primary">মোট খরচ</div>
            <div className="text-sm font-bold text-primary">{taka(totalCost)}</div>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {items.map((s) => {
          const sum = summaries?.[s.id];
          return (
            <Link
              key={s.id}
              to="/shootings"
              className="flex items-start gap-3 rounded-2xl border bg-card p-4 transition hover:bg-accent/40 active:scale-[0.99]"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Clapperboard className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{s.name}</div>
                <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <Calendar className="h-3 w-3" /> {bnDate(s.shoot_date)}
                </div>
                {kind === "channel" && s.director && (
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <span className="text-muted-foreground/70 shrink-0">পরিচালক:</span>
                    <DirectorChip name={s.director} size={14} />
                  </div>
                )}
                {kind === "director" && s.channel && (
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <span className="text-muted-foreground/70 shrink-0">চ্যানেল:</span>
                    <ChannelChip name={s.channel} size={14} />
                  </div>
                )}
                {s.location && (
                  <div className="truncate text-xs text-muted-foreground">
                    {s.location}
                  </div>
                )}
              </div>
              <div className="text-right">
                <div className="text-[10.5px] text-muted-foreground">খরচ</div>
                <div className="text-sm font-bold text-primary">
                  {taka(sum?.total_cost ?? 0)}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function ChannelOwnershipToggle({ name }: { name: string }) {
  const qc = useQueryClient();
  const { data: channels = [] } = useChannels();
  const ch = channels.find((c) => c.name === name);
  const isOwn = !!ch?.is_own;

  const toggle = useMutation({
    mutationFn: async (nextIsOwn: boolean) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("লগইন প্রয়োজন");
      const { error } = await supabase
        .from("channels")
        .update({ is_own: nextIsOwn })
        .eq("owner_id", u.user.id)
        .eq("name", name);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["channels"] });
      qc.invalidateQueries({ queryKey: ["client-channel-summary"] });
      toast.success("সংরক্ষণ হয়েছে");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
      <div className="min-w-0 pr-2">
        <div className="text-sm font-semibold">নিজের চ্যানেল</div>
        <div className="text-[11px] text-muted-foreground">
          {isOwn
            ? "এই চ্যানেলের কাজ ক্লায়েন্ট বকেয়া হিসাবে গণ্য হবে না"
            : "বাহিরের/ক্লায়েন্ট চ্যানেল — চুক্তি ও বকেয়া হিসাব রাখা যাবে"}
        </div>
      </div>
      <Switch checked={isOwn} onCheckedChange={(v) => toggle.mutate(v)} disabled={toggle.isPending} />
    </div>
  );
}

function ChannelSharedToggle({ name }: { name: string }) {
  const qc = useQueryClient();
  const { data: channels = [] } = useChannels();
  const ch = channels.find((c) => c.name === name);
  const isShared = !!ch?.is_shared;

  const toggle = useMutation({
    mutationFn: async (next: boolean) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("লগইন প্রয়োজন");
      const { error } = await supabase
        .from("channels")
        .update({ is_shared: next })
        .eq("owner_id", u.user.id)
        .eq("name", name);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["channels"] });
      qc.invalidateQueries({ queryKey: ["shared-channel-summary"] });
      qc.invalidateQueries({ queryKey: ["partner-ledger"] });
      toast.success("সংরক্ষণ হয়েছে");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2">
      <div className="min-w-0 pr-2">
        <div className="text-sm font-semibold">শেয়ার চ্যানেল</div>
        <div className="text-[11px] text-muted-foreground">
          {isShared
            ? "দুই পক্ষের মালিকানা — ইনকাম খরচ বাদে ভাগ হবে"
            : "চালু করলে মালিক যোগ করে ইনকাম ভাগ করা যাবে"}
        </div>
      </div>
      <Switch checked={isShared} onCheckedChange={(v) => toggle.mutate(v)} disabled={toggle.isPending} />
    </div>
  );
}

type MemberLite = { id: string; name: string; role: string | null; photo_url: string | null };

function useMembersLite(enabled: boolean) {
  return useQuery({
    queryKey: ["members-lite"],
    enabled,
    staleTime: 1000 * 60 * 5,
    queryFn: async () => {
      const { data, error } = await supabase.from("members").select("id, name, role, photo_url").order("name");
      if (error) throw error;
      return (data ?? []) as MemberLite[];
    },
  });
}

/** সদস্যের স্টোরেজ ছবি → পরিচালকের ছবি (data URL), ব্যর্থ হলে null */
async function memberPhotoToDataUrl(path: string | null) {
  if (!path) return null;
  try {
    const { data, error } = await supabase.storage.from(MEMBER_PHOTO_BUCKET).download(path);
    if (error || !data) return null;
    return await fileToDataUrl(new File([data], "photo", { type: data.type || "image/jpeg" }), 256);
  } catch {
    return null;
  }
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

function AddBrandDialog({ kind }: { kind: "channel" | "director" }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const isDirector = kind === "director";
  const { data: members = [], isLoading: membersLoading } = useMembersLite(open && isDirector);
  const { data: directors = [] } = useDirectors();
  const { data: channels = [] } = useChannels();

  const existing = useMemo(
    () => new Set((isDirector ? directors : channels).map((d) => norm(d.name))),
    [isDirector, directors, channels],
  );
  const q = norm(name);
  const filteredMembers = q ? members.filter((m) => norm(m.name).includes(q)) : members;
  const exactExists = q.length > 0 && existing.has(q);

  const add = useMutation({
    mutationFn: async (pick?: { name: string; photoPath?: string | null }) => {
      const trimmed = (pick?.name ?? name).trim();
      if (!trimmed) throw new Error("নাম লিখুন");
      if (existing.has(norm(trimmed))) throw new Error(`“${trimmed}” আগে থেকেই যুক্ত আছে`);
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("লগইন প্রয়োজন");
      const row: Record<string, unknown> = { owner_id: u.user.id, name: trimmed };
      if (isDirector && pick?.photoPath) {
        const photo = await memberPhotoToDataUrl(pick.photoPath);
        if (photo) row.photo_url = photo;
      }
      const { error } = await supabase.from(isDirector ? "directors" : "channels").insert(row as never);
      if (error) {
        if (error.code === "23505") throw new Error(`“${trimmed}” আগে থেকেই যুক্ত আছে`);
        throw error;
      }
      return trimmed;
    },
    onSuccess: (added) => {
      qc.invalidateQueries({ queryKey: [isDirector ? "directors" : "channels"] });
      toast.success(isDirector ? `“${added}” পরিচালক হিসেবে যোগ হয়েছে` : "চ্যানেল যোগ হয়েছে");
      setName("");
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setName(""); }}>
      <DialogTrigger asChild>
        <Button size="icon" className="shrink-0" aria-label={isDirector ? "নতুন পরিচালক" : "নতুন চ্যানেল"}>
          <Plus className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className={isDirector ? "flex max-h-[85dvh] flex-col gap-3 sm:max-w-md" : "sm:max-w-sm"}>
        <DialogHeader>
          <DialogTitle>{isDirector ? "নতুন পরিচালক যোগ করুন" : "নতুন চ্যানেল যোগ করুন"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate(undefined);
          }}
        >
          <div className="relative">
            {isDirector && <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />}
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isDirector ? "সদস্য খুঁজুন বা নতুন নাম লিখুন" : "চ্যানেলের নাম"}
              className={isDirector ? "pl-9" : ""}
            />
          </div>
          {(!isDirector || name.trim()) && (
            <Button type="submit" className="w-full gap-1.5" disabled={add.isPending || !name.trim() || exactExists}>
              {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              {exactExists
                ? "এই নাম আগে থেকেই আছে"
                : isDirector
                ? `নতুন নাম “${name.trim()}” যোগ করুন`
                : "সংরক্ষণ করুন"}
            </Button>
          )}
        </form>

        {isDirector && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">সদস্য তালিকা থেকে বাছুন</div>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
              {membersLoading && <div className="py-6 text-center text-sm text-muted-foreground">লোড হচ্ছে…</div>}
              {!membersLoading && filteredMembers.length === 0 && (
                <div className="rounded-xl border border-dashed py-5 text-center text-xs text-muted-foreground">
                  কোনো সদস্য মেলেনি — উপরের বাটনে নতুন নাম যোগ করুন
                </div>
              )}
              {filteredMembers.map((m) => {
                const already = existing.has(norm(m.name));
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={already || add.isPending}
                    onClick={() => add.mutate({ name: m.name, photoPath: m.photo_url })}
                    className="flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2 text-left transition hover:border-primary/40 hover:bg-primary/5 active:scale-[0.99] disabled:cursor-default disabled:opacity-60 disabled:hover:bg-card"
                  >
                    <MemberAvatar name={m.name} photoUrl={m.photo_url} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{m.name}</div>
                      {m.role && <div className="truncate text-[11px] text-muted-foreground">{m.role}</div>}
                    </div>
                    {already ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        <Check className="h-3 w-3" /> যুক্ত আছে
                      </span>
                    ) : (
                      <Plus className="h-4 w-4 shrink-0 text-primary" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** দুটি নাম একই ব্যক্তির হতে পারে কিনা — একটি অন্যটির অংশ বা প্রথম শব্দ মিলে */
function looksSimilar(a: string, b: string) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const fx = x.split(" ")[0], fy = y.split(" ")[0];
  return fx.length >= 3 && fx === fy;
}

/** পরিচালকের ডুপ্লিকেট/ভিন্ন বানানের নাম এই নামের সাথে এক করা */
function DirectorMergeButton({
  target,
  allGroups,
  onRenamed,
}: {
  target: string;
  allGroups: { name: string; items: Shooting[] }[];
  onRenamed: (newName: string) => void;
}) {
  const qc = useQueryClient();
  const { data: directors = [] } = useDirectors();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"member" | "director">("member");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [pickedMember, setPickedMember] = useState<MemberLite | null>(null);
  const { data: members = [], isLoading: membersLoading } = useMembersLite(open);

  const candidates = useMemo(() => {
    const list = allGroups
      .filter((g) => g.name !== target)
      .map((g) => ({ ...g, similar: looksSimilar(g.name, target) }));
    return list.sort((a, b) => Number(b.similar) - Number(a.similar) || a.name.localeCompare(b.name, "bn"));
  }, [allGroups, target]);
  const memberCandidates = useMemo(
    () =>
      members
        .map((m) => ({ ...m, similar: looksSimilar(m.name, target) }))
        .sort((a, b) => Number(b.similar) - Number(a.similar) || a.name.localeCompare(b.name)),
    [members, target],
  );
  const q = norm(search);
  const shown = q ? candidates.filter((c) => norm(c.name).includes(q)) : candidates;
  const shownMembers = q ? memberCandidates.filter((m) => norm(m.name).includes(q)) : memberCandidates;
  const movingCount = candidates.filter((c) => picked.includes(c.name)).reduce((a, c) => a + c.items.length, 0);
  const targetCount = allGroups.find((g) => g.name === target)?.items.length ?? 0;

  const reset = () => { setPicked([]); setPickedMember(null); setSearch(""); };
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["shootings"] });
    qc.invalidateQueries({ queryKey: ["directors"] });
    qc.invalidateQueries({ queryKey: ["add-shooting-recent"] });
  };

  // পরিচালক ↔ পরিচালক: বাছাই করা নামগুলো এই নামের মধ্যে
  const merge = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("লগইন প্রয়োজন");
      // টার্গেট নামটি পরিচালক টেবিলে না থাকলে যোগ করি
      let targetRec = directors.find((d) => d.name === target);
      if (!targetRec) {
        await supabase.from("directors").insert({ owner_id: u.user.id, name: target });
      }
      for (const src of picked) {
        // গ্রুপের নাম trim করা; শুটিংয়ে আসল লেখা (আগে-পরে স্পেসসহ) যা আছে সবগুলোই বদলাই
        const rawNames = new Set<string>([src]);
        allGroups.find((g) => g.name === src)?.items.forEach((i) => i.director && rawNames.add(i.director));
        const { error: upErr } = await supabase.from("shootings").update({ director: target }).in("director", [...rawNames]);
        if (upErr) throw upErr;
        const srcRec = directors.find((d) => d.name === src);
        // টার্গেটের ছবি না থাকলে ডুপ্লিকেটের ছবিটি রেখে দেই
        if (srcRec?.photo_url && !targetRec?.photo_url) {
          await supabase.from("directors").update({ photo_url: srcRec.photo_url }).eq("owner_id", u.user.id).eq("name", target);
          targetRec = { ...(targetRec ?? { id: "", name: target }), photo_url: srcRec.photo_url };
        }
        if (srcRec) {
          const { error: delErr } = await supabase.from("directors").delete().eq("id", srcRec.id);
          if (delErr) throw delErr;
        }
      }
      return picked.length;
    },
    onSuccess: (n) => {
      invalidate();
      toast.success(`${toBn(n)}টি নাম “${target}”-এর সাথে এক করা হয়েছে`, {
        description: `${toBn(movingCount)}টি শুটিং এখন “${target}” নামে`,
      });
      reset();
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // পরিচালক → সদস্য: এই পরিচালক সদস্যের নাম ও প্রোফাইল ছবি নেবে
  const linkMember = useMutation({
    mutationFn: async (m: MemberLite) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("লগইন প্রয়োজন");
      const newName = m.name.trim();
      const photo = await memberPhotoToDataUrl(m.photo_url);

      const rawNames = new Set<string>([target]);
      allGroups.find((g) => g.name === target)?.items.forEach((i) => i.director && rawNames.add(i.director));
      if (newName !== target || rawNames.size > 1) {
        const { error } = await supabase.from("shootings").update({ director: newName }).in("director", [...rawNames]);
        if (error) throw error;
      }

      const currentRec = directors.find((d) => d.name === target);
      const memberRec = newName === target ? currentRec : directors.find((d) => norm(d.name) === norm(newName));
      if (memberRec) {
        // সদস্যের নামে পরিচালক আগে থেকেই আছে — ছবি হালনাগাদ করে পুরনোটি মুছে দেই
        if (currentRec && currentRec.id !== memberRec.id) {
          const { error } = await supabase.from("directors").delete().eq("id", currentRec.id);
          if (error) throw error;
        }
        const patch = { ...(photo ? { photo_url: photo } : {}), ...(memberRec.name !== newName ? { name: newName } : {}) };
        if (Object.keys(patch).length) {
          const { error } = await supabase.from("directors").update(patch).eq("id", memberRec.id);
          if (error) throw error;
        }
        return newName;
      }
      if (currentRec) {
        const { error } = await supabase
          .from("directors")
          .update({ name: newName, ...(photo ? { photo_url: photo } : {}) })
          .eq("id", currentRec.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("directors")
          .insert({ owner_id: u.user.id, name: newName, ...(photo ? { photo_url: photo } : {}) });
        if (error) throw error;
      }
      return newName;
    },
    onSuccess: (finalName) => {
      invalidate();
      toast.success(`“${target}” এখন সদস্য “${finalName}”-এর সাথে যুক্ত`, {
        description: "সদস্যের নাম ও প্রোফাইল ছবি দেখানো হবে",
      });
      reset();
      setOpen(false);
      onRenamed(finalName);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const busy = merge.isPending || linkMember.isPending;

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-xl border border-amber-300/50 bg-amber-50/60 px-3 py-2 text-left transition hover:bg-amber-50 dark:border-amber-900/40 dark:bg-amber-950/20"
        >
          <div className="min-w-0 pr-2">
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <Merge className="h-4 w-4 text-amber-600" /> সদস্য বা অন্য নামের সাথে মার্জ করুন
            </div>
            <div className="text-[11px] text-muted-foreground">সদস্যের সাথে যুক্ত করলে সদস্যের নাম ও ছবি দেখাবে</div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-3 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="pr-6 text-base">“{target}” মার্জ করুন</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {([
            ["member", "সদস্যের সাথে"],
            ["director", "অন্য পরিচালক নাম"],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => { setMode(k); setSearch(""); }}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="-mt-1 text-xs text-muted-foreground">
          {mode === "member"
            ? `যে সদস্যকে বাছবেন, “${target}”-এর ${toBn(targetCount)}টি শুটিং সেই সদস্যের নামে যাবে এবং সদস্যের প্রোফাইল ছবি পরিচালকের ছবি হবে।`
            : `যে নামগুলো বাছবেন সেগুলোর সব শুটিং “${target}” নামে চলে যাবে এবং পুরনো নামগুলো তালিকা থেকে মুছে যাবে।`}
        </p>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={mode === "member" ? "সদস্য খুঁজুন…" : "নাম খুঁজুন…"}
            className="pl-9"
          />
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {mode === "member" ? (
            <>
              {membersLoading && <div className="py-6 text-center text-sm text-muted-foreground">লোড হচ্ছে…</div>}
              {!membersLoading && shownMembers.length === 0 && (
                <div className="rounded-xl border border-dashed py-6 text-center text-xs text-muted-foreground">কোনো সদস্য মেলেনি</div>
              )}
              {shownMembers.map((m) => {
                const on = pickedMember?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPickedMember(on ? null : m)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99] ${
                      on ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30" : "bg-card hover:bg-accent/40"
                    }`}
                  >
                    <MemberAvatar name={m.name} photoUrl={m.photo_url} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold">{m.name}</span>
                        {m.similar && <SimilarBadge />}
                      </div>
                      {m.role && <div className="truncate text-[11px] text-muted-foreground">{m.role}</div>}
                    </div>
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition ${
                        on ? "border-emerald-600 bg-emerald-600 text-white" : "border-muted-foreground/30"
                      }`}
                    >
                      {on && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </>
          ) : (
            <>
              {shown.length === 0 && (
                <div className="rounded-xl border border-dashed py-6 text-center text-xs text-muted-foreground">আর কোনো পরিচালক নেই</div>
              )}
              {shown.map((c) => {
                const on = picked.includes(c.name);
                const rec = directors.find((d) => d.name === c.name);
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setPicked((p) => (on ? p.filter((x) => x !== c.name) : [...p, c.name]))}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99] ${
                      on ? "border-amber-400 bg-amber-50 dark:bg-amber-950/30" : "bg-card hover:bg-accent/40"
                    }`}
                  >
                    <BrandAvatar kind="director" name={c.name} src={rec?.photo_url} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold">{c.name}</span>
                        {c.similar && <SimilarBadge />}
                      </div>
                      <div className="text-[11px] text-muted-foreground">{toBn(c.items.length)} টি শুটিং</div>
                    </div>
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition ${
                        on ? "border-amber-500 bg-amber-500 text-white" : "border-muted-foreground/30"
                      }`}
                    >
                      {on && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        {mode === "member" ? (
          <Button
            onClick={() => pickedMember && linkMember.mutate(pickedMember)}
            disabled={!pickedMember || busy}
            className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          >
            {linkMember.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            {pickedMember ? `“${pickedMember.name}”-এর সাথে যুক্ত করুন` : "সদস্য বাছুন"}
          </Button>
        ) : (
          <Button
            onClick={() => merge.mutate()}
            disabled={picked.length === 0 || busy}
            className="w-full gap-1.5 bg-amber-600 text-white hover:bg-amber-700"
          >
            {merge.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Merge className="h-4 w-4" />}
            {picked.length === 0
              ? "মার্জ করার নাম বাছুন"
              : `${toBn(picked.length)}টি নাম মার্জ করুন (${toBn(movingCount)}টি শুটিং)`}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SimilarBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-px text-[9.5px] font-bold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
      <Sparkles className="h-2.5 w-2.5" /> মিল আছে
    </span>
  );
}
