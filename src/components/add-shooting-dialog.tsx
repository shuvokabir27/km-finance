import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Plus, Check } from "lucide-react";
import { toast } from "sonner";
import { ChannelField, DirectorField, LocationField, ensureChannel, ensureDirector, useChannels } from "@/lib/brand";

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
  const [date, setDate] = useState(() => defaultDate ?? new Date().toISOString().slice(0, 10));

  // ডায়ালগ খোলার সময় বাইরের তারিখটি (যেমন হাজিরা পেজের তারিখ) বসিয়ে দেই
  useEffect(() => {
    if (open && defaultDate) setDate(defaultDate);
  }, [open, defaultDate]);
  const [director, setDirector] = useState("");
  const [channel, setChannel] = useState("");
  const [contractAmount, setContractAmount] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");

  const selectedChannel = channels.find((c) => c.name === channel.trim());
  const isExternalChannel =
    channel.trim().length > 0 && !selectedChannel?.is_own && !selectedChannel?.is_shared;

  const create = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("লগইন প্রয়োজন");
      if (!name.trim()) throw new Error("নাম দিন");
      const chan = await ensureChannel(channel);
      const dir = await ensureDirector(director);
      const { error } = await supabase.from("shootings").insert({
        owner_id: u.user.id,
        name: name.trim(),
        shoot_date: date,
        director: dir,
        channel: chan,
        location: location.trim() || null,
        note: note.trim() || null,
        contract_amount: isExternalChannel && contractAmount ? Number(contractAmount) : null,
      });
      if (error) {
        if (error.code === "23505") throw new Error("একই তারিখে এই নামে শুটিং আছে");
        throw error;
      }
      return { name: name.trim(), date };
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["shootings-on", created.date] });
      qc.invalidateQueries({ queryKey: ["shootings"] });
      qc.invalidateQueries({ queryKey: ["channels"] });
      qc.invalidateQueries({ queryKey: ["directors"] });
      qc.invalidateQueries({ queryKey: ["shooting-locations"] });
      qc.invalidateQueries({ queryKey: ["client-channel-summary"] });
      toast.success("শুটিং যোগ হয়েছে");
      setOpen(false);
      setName(""); setDirector(""); setChannel(""); setContractAmount(""); setLocation(""); setNote("");
      onCreated?.(created);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button size="sm"><Plus className="mr-1 h-4 w-4" /> যোগ করুন</Button>}
      </DialogTrigger>
      <DialogContent
        className={glassDialogClass}
        // বাইরে ক্লিক করলে যেন ফর্ম বন্ধ না হয় (টাইপ করা তথ্য হারাবে না) — শুধু ✕ বাটনে বন্ধ হবে
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="pb-1">
          <DialogTitle className="text-center text-xl font-bold tracking-tight text-emerald-900 dark:text-emerald-200">
            নতুন শুটিং
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={<>নাম <span className="text-red-400">*</span></>}>
            <Input className={glassInputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="যেমন: নাটকের নাম" />
          </Field>
          <Field label="তারিখ">
            <Input type="date" className={glassInputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="পরিচালক">
            <DirectorField value={director} onChange={setDirector} className={glassInputClass} />
          </Field>
          <Field label="চ্যানেল">
            <ChannelField value={channel} onChange={setChannel} className={glassInputClass} />
          </Field>
          {isExternalChannel && (
            <Field label={<>চুক্তি মূল্য (৳) <span className="text-[10px] font-normal text-emerald-700/60">— এই ক্লায়েন্ট শুটিং থেকে প্রাপ্য</span></>}>
              <Input
                type="text"
                inputMode="decimal"
                className={glassInputClass}
                value={contractAmount}
                onChange={(e) => setContractAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="যেমন: 20000"
              />
            </Field>
          )}
          <Field label="স্থান">
            <LocationField value={location} onChange={setLocation} className={glassInputClass} />
          </Field>
          <Field label="নোট">
            <Textarea rows={2} className={`${glassInputClass} resize-none`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="অতিরিক্ত তথ্য লিখুন..." />
          </Field>
        </div>
        <DialogFooter className="mt-2">
          <Button
            onClick={() => create.mutate()}
            disabled={!name.trim() || create.isPending}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-base font-bold text-white shadow-[0_8px_20px_-4px_rgba(5,150,105,0.4)] hover:bg-emerald-700 active:scale-[0.98]"
          >
            <span>সংরক্ষণ করুন</span>
            <Check className="h-5 w-5" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const glassDialogClass =
  "max-w-md gap-3 rounded-[28px] border border-white/40 bg-white/85 p-6 shadow-[0_20px_50px_-10px_rgba(5,150,105,0.25)] backdrop-blur-xl dark:bg-zinc-900/80 dark:border-white/10";

const glassInputClass =
  "h-12 rounded-2xl border-emerald-100/80 bg-white/70 px-4 text-emerald-950 shadow-sm placeholder:text-emerald-900/30 focus-visible:border-emerald-500/50 focus-visible:ring-2 focus-visible:ring-emerald-500/20 dark:bg-white/5 dark:border-white/10 dark:text-emerald-50 dark:placeholder:text-emerald-100/30";

function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="ml-1 text-sm font-semibold text-emerald-800/80 dark:text-emerald-200/80">{label}</Label>
      {children}
    </div>
  );
}
