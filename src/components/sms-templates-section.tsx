import { useEffect, useRef, useState } from "react";
import { MessageSquareText, ChevronDown, RotateCcw, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  DEFAULT_SMS_TEMPLATES,
  SMS_TEMPLATE_KEYS,
  SMS_TEMPLATE_META,
  previewSmsTemplate,
  smsPartCount,
  type SmsTemplateKey,
  type SmsTemplates,
} from "@/lib/sms-templates";
import { useSaveSmsTemplates, useSmsTemplates } from "@/lib/use-sms-templates";
import { toBn } from "@/lib/format";

/** সেটিংসের ভেতরে "SMS ফরম্যাট" অংশ — সব SMS এর লেখা এখান থেকে এডিট করা যায় */
export function SmsTemplatesSection() {
  const { data: saved, isLoading } = useSmsTemplates();
  const saveMut = useSaveSmsTemplates();
  const [draft, setDraft] = useState<SmsTemplates>(DEFAULT_SMS_TEMPLATES);
  const [openKey, setOpenKey] = useState<SmsTemplateKey | null>(null);
  const refs = useRef<Partial<Record<SmsTemplateKey, HTMLTextAreaElement | null>>>({});

  useEffect(() => {
    if (saved) setDraft(saved);
  }, [saved]);

  const dirty = !!saved && SMS_TEMPLATE_KEYS.some((k) => draft[k] !== saved[k]);

  const insertVar = (k: SmsTemplateKey, v: string) => {
    const el = refs.current[k];
    const token = `{${v}}`;
    const cur = draft[k];
    const start = el?.selectionStart ?? cur.length;
    const end = el?.selectionEnd ?? cur.length;
    const next = cur.slice(0, start) + token + cur.slice(end);
    setDraft((d) => ({ ...d, [k]: next }));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const save = () => {
    const empty = SMS_TEMPLATE_KEYS.find((k) => !draft[k].trim());
    if (empty) {
      toast.error(`“${SMS_TEMPLATE_META[empty].label}” খালি রাখা যাবে না`);
      setOpenKey(empty);
      return;
    }
    saveMut.mutate(draft, {
      onSuccess: () => toast.success("SMS ফরম্যাট সেভ হয়েছে"),
      onError: (e: Error) => toast.error(e.message),
    });
  };

  return (
    <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
      <div className="flex items-center gap-1.5 text-sm font-medium">
        <MessageSquareText className="h-4 w-4 text-primary" /> SMS ফরম্যাট
      </div>
      <p className="text-xs text-muted-foreground">
        সদস্য ও ক্লায়েন্টদের কাছে যাওয়া প্রতিটি SMS এর লেখা বদলাতে পারবেন। {"{নাম}"} এর মতো ঘরগুলোতে পাঠানোর সময় আসল তথ্য বসে যাবে।
      </p>

      {isLoading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-1.5">
          {SMS_TEMPLATE_KEYS.map((k) => {
            const meta = SMS_TEMPLATE_META[k];
            const isOpen = openKey === k;
            const changed = saved ? draft[k] !== saved[k] : false;
            const isDefault = draft[k] === DEFAULT_SMS_TEMPLATES[k];
            const preview = previewSmsTemplate(k, draft[k]);
            const parts = smsPartCount(preview);
            return (
              <div key={k} className="overflow-hidden rounded-lg border bg-card">
                <button
                  type="button"
                  onClick={() => setOpenKey(isOpen ? null : k)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <span className="truncate">{meta.label}</span>
                      {changed && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" title="সেভ করা হয়নি" />}
                      {!isDefault && !changed && (
                        <span className="shrink-0 rounded bg-primary/10 px-1 text-[9.5px] font-medium text-primary">কাস্টম</span>
                      )}
                    </div>
                    <div className="truncate text-[10.5px] text-muted-foreground">{meta.description}</div>
                  </div>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>

                {isOpen && (
                  <div className="space-y-2 border-t px-3 py-2.5">
                    <Textarea
                      ref={(el) => {
                        refs.current[k] = el;
                      }}
                      rows={4}
                      value={draft[k]}
                      onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                      className="resize-none text-sm"
                    />
                    <div>
                      <div className="mb-1 text-[10.5px] font-medium text-muted-foreground">ঘর যোগ করুন (চাপ দিলে লেখায় বসবে):</div>
                      <div className="flex flex-wrap gap-1">
                        {meta.placeholders.map((p) => (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => insertVar(k, p.key)}
                            title={p.desc}
                            className="rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10"
                          >
                            {`{${p.key}}`}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-lg bg-emerald-50/70 p-2 dark:bg-emerald-950/30">
                      <div className="mb-0.5 flex items-center justify-between text-[10.5px] font-medium text-emerald-800 dark:text-emerald-300">
                        <span>প্রিভিউ</span>
                        <span className={parts > 1 ? "text-amber-700 dark:text-amber-300" : ""}>
                          {toBn([...preview].length)} অক্ষর · {toBn(parts)} টি SMS
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-xs text-emerald-950 dark:text-emerald-100">{preview}</p>
                    </div>
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, [k]: DEFAULT_SMS_TEMPLATES[k] }))}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                      >
                        <RotateCcw className="h-3 w-3" /> ডিফল্ট লেখায় ফিরিয়ে নিন
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Button
        type="button"
        size="sm"
        variant={dirty ? "default" : "outline"}
        onClick={save}
        disabled={!dirty || saveMut.isPending}
        className="w-full gap-1.5"
      >
        {saveMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
        SMS ফরম্যাট সেভ করুন
      </Button>
    </div>
  );
}
