import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestMemberOtp, verifyMemberOtp } from "@/lib/member-otp.functions";
import { AlertCircle, Lock, Smartphone, ShieldCheck, Check } from "lucide-react";
import { toBn } from "@/lib/format";
import kmLogo from "@/assets/km-logo.png";

export function MemberOtpGate({
  memberId,
  error,
  onLogin,
  embedded = false,
}: {
  memberId?: string;
  error: string | null;
  onLogin: (session: string, memberId: string) => void;
  /** শুধু ফর্মটুকু দেখাবে — অন্য পেজের কার্ডের ভেতরে বসানোর জন্য */
  embedded?: boolean;
}) {
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const [limitErrorMessage, setLimitErrorMessage] = useState<string | null>(null);

  const send = useMutation({
    mutationFn: () => requestMemberOtp({ data: { mobile, memberId } }),
    onSuccess: (r) => {
      setSent(r.masked);
      setLimitErrorMessage(null);
      if (r.remainingToday !== undefined) {
        setRemainingToday(r.remainingToday);
        const remMsg =
          r.remainingToday > 0
            ? `কোড পাঠানো হয়েছে (আজ আর ${toBn(r.remainingToday)}টি বাকি)`
            : "কোড পাঠানো হয়েছে (আজকের এটিই শেষ OTP)";
        toast.success(remMsg);
      } else {
        toast.success("কোড পাঠানো হয়েছে");
      }
    },
    onError: (e: Error) => {
      if (
        e.message.includes("লিমিট শেষ") ||
        e.message.includes("limit is end") ||
        e.message.includes("আগামীকাল")
      ) {
        setLimitErrorMessage(e.message);
      }
      toast.error(e.message);
    },
  });

  const verify = useMutation({
    mutationFn: () => verifyMemberOtp({ data: { mobile, code } }),
    onSuccess: (r) => {
      if (memberId && r.memberId !== memberId) {
        toast.error("এই নম্বরটি এই প্রফাইলের নয়");
        return;
      }
      onLogin(r.session, r.memberId);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const isLimitEnded = !!limitErrorMessage;

  const step = sent ? 2 : 1;

  const body = (
    <>
        <div className="text-center">
          {embedded ? (
            <div className="mb-4 flex flex-col items-center">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white p-1.5 shadow-lg shadow-red-900/10 ring-1 ring-red-100 dark:ring-zinc-800">
                <img src={kmLogo} alt="Kuakata Multimedia" className="h-full w-full object-contain" />
              </div>
              <div className="mt-2.5 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">Kuakata Multimedia</div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-red-600 dark:text-red-400">
                Create · Produce · Inspire
              </div>
              <div className="mt-4 h-px w-full bg-gradient-to-r from-transparent via-border to-transparent" />
            </div>
          ) : (
            <div className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 text-white shadow-md shadow-red-500/30">
              {step === 1 ? <Smartphone className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
          )}
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">সদস্য লগইন</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {step === 1
              ? "আপনার মোবাইল নম্বর দিন, ফোনে আসা কোড দিয়ে প্রফাইলে ঢুকুন।"
              : "ফোনে আসা ৬ ডিজিটের কোডটি লিখুন।"}
          </p>
        </div>

        {/* Steps */}
        <div className="flex items-center justify-center gap-2 text-[11px] font-semibold">
          <StepDot n={1} label="মোবাইল নম্বর" active={step === 1} done={step > 1} />
          <span className={`h-px w-8 ${step > 1 ? "bg-red-500" : "bg-slate-200 dark:bg-zinc-700"}`} />
          <StepDot n={2} label="OTP কোড" active={step === 2} done={false} />
        </div>

        {error && !error.includes("লগইন প্রয়োজন") && (
          <p className="rounded-xl bg-destructive/10 px-3 py-2 text-center text-xs text-destructive">{error}</p>
        )}

        {isLimitEnded && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3.5 text-center text-xs text-destructive animate-in fade-in">
            <AlertCircle className="mx-auto mb-1.5 h-6 w-6 text-destructive" />
            <div className="font-bold">আজকের OTP লিমিট শেষ!</div>
            <div className="mt-1 leading-relaxed">{limitErrorMessage}</div>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">মোবাইল নম্বর</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5 border-r pr-2.5 text-sm font-semibold text-slate-500">
              <Smartphone className="h-4 w-4 text-red-600" /> +88
            </span>
            <Input
              inputMode="numeric"
              placeholder="01XXXXXXXXX"
              value={mobile}
              disabled={!!sent}
              onChange={(e) => {
                setMobile(e.target.value.replace(/\D/g, "").slice(0, 11));
                setLimitErrorMessage(null);
              }}
              className="h-12 rounded-xl pl-[5.5rem] font-mono text-base tracking-wider focus-visible:ring-red-500"
            />
          </div>
          {!sent && (
            <p className="text-[11px] text-muted-foreground">
              দৈনিক সর্বোচ্চ ২টি OTP পাঠানো যাবে
            </p>
          )}
        </div>

        {!sent ? (
          <Button
            className="w-full h-12 rounded-xl bg-red-600 font-bold text-white shadow-md shadow-red-600/30 hover:bg-red-700"
            disabled={mobile.length !== 11 || send.isPending || isLimitEnded}
            onClick={() => send.mutate()}
          >
            {send.isPending ? "পাঠানো হচ্ছে…" : isLimitEnded ? "আজকের লিমিট শেষ" : "OTP পাঠান"}
          </Button>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl bg-primary/5 p-3 text-center text-xs text-muted-foreground border border-primary/10">
              <span className="font-semibold text-foreground">{sent}</span> নম্বরে ৬ ডিজিটের কোড পাঠানো হয়েছে।
              {remainingToday !== null && (
                <div className="mt-1 text-[11px] text-primary font-medium">
                  {remainingToday > 0
                    ? `(আজ আর ${toBn(remainingToday)}টি OTP পাঠানো যাবে)`
                    : "(আজকের জন্য এটিই শেষ OTP)"}
                </div>
              )}
            </div>

            <Input
              inputMode="numeric"
              placeholder="৬ ডিজিটের কোড"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="h-12 rounded-xl text-center font-mono text-xl tracking-[0.5em] focus-visible:ring-red-500"
            />

            <Button
              className="w-full h-12 rounded-xl bg-red-600 font-bold text-white shadow-md shadow-red-600/30 hover:bg-red-700"
              disabled={code.length !== 6 || verify.isPending}
              onClick={() => verify.mutate()}
            >
              {verify.isPending ? "যাচাই হচ্ছে…" : "লগইন"}
            </Button>

            <button
              type="button"
              className="w-full text-xs text-muted-foreground hover:underline text-center"
              onClick={() => {
                setSent(null);
                setCode("");
                setLimitErrorMessage(null);
              }}
            >
              নম্বর বদলান / আবার কোড নিন
            </button>
          </div>
        )}
    </>
  );

  if (embedded) return <div className="space-y-4">{body}</div>;

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-gradient-to-br from-red-50 via-white to-rose-50 px-4 py-10 dark:from-zinc-950 dark:via-zinc-950 dark:to-red-950/40">
      {/* background decoration */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-red-300/30 blur-3xl dark:bg-red-700/20" />
      <div className="pointer-events-none absolute -bottom-28 -right-20 h-80 w-80 rounded-full bg-rose-300/30 blur-3xl dark:bg-rose-700/20" />
      <div className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(circle_at_1px_1px,rgba(220,38,38,0.14)_1px,transparent_0)] [background-size:18px_18px]" />

      <div className="relative w-full max-w-sm">
        {/* Brand */}
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="grid h-20 w-20 place-items-center rounded-3xl bg-white p-2 shadow-xl shadow-red-900/10 ring-1 ring-red-100 dark:ring-zinc-800">
            <img src={kmLogo} alt="Kuakata Multimedia" className="h-full w-full object-contain" />
          </div>
          <div className="mt-3 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">Kuakata Multimedia</div>
          <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-red-700 dark:text-red-400">
            Create · Produce · Inspire
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-white/70 bg-white/90 shadow-[0_30px_70px_-30px_rgba(127,29,29,0.45)] backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-900/80">
          <div className="h-1.5 bg-gradient-to-r from-red-500 via-rose-500 to-orange-400" />
          <div className="space-y-4 p-6">
            {body}
          </div>
        </div>

        <div className="mt-5 flex flex-col items-center gap-1 text-center text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-red-600" /> নিরাপদ OTP যাচাই — আপনার তথ্য সুরক্ষিত
          </span>
          <span>© {toBn(String(new Date().getFullYear()))} Kuakata Multimedia</span>
        </div>
      </div>
    </div>
  );
}

function StepDot({ n, label, active, done }: { n: number; label: string; active: boolean; done: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${active || done ? "text-red-700 dark:text-red-400" : "text-muted-foreground"}`}>
      <span
        className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold ${
          done
            ? "bg-red-500 text-white"
            : active
              ? "bg-red-600 text-white ring-4 ring-red-100 dark:ring-red-900/50"
              : "bg-slate-100 text-slate-500 dark:bg-zinc-800"
        }`}
      >
        {done ? <Check className="h-3 w-3" /> : toBn(String(n))}
      </span>
      {label}
    </span>
  );
}

