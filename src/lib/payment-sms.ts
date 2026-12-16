import { toast } from "sonner";
import { sendAttendanceSms, sendPaymentSms } from "@/lib/bulk-sms.functions";
import { bnDate, toBn } from "@/lib/format";

/**
 * পেমেন্ট সেভ হওয়ার পর সদস্যকে SMS পাঠায় (ফরম্যাট সেটিংস থেকে বদলানো যায়)।
 * SMS ব্যর্থ হলেও পেমেন্ট আটকায় না — শুধু একটা সতর্কবার্তা দেখায়।
 */
export function notifyPaymentSms(memberId: string, amount: number, method?: string | null, paidAt?: string) {
  if (!memberId || !(amount > 0)) return;
  sendPaymentSms({
    data: { memberId, amount, method: method ?? "cash", dateLabel: bnDate(paidAt ?? new Date().toISOString()) },
  })
    .then((res) => {
      if (res?.sent) toast.success("সদস্যকে SMS পাঠানো হয়েছে");
      else if (res?.reason) toast.warning(`SMS যায়নি: ${res.reason}`);
    })
    .catch((e: Error) => toast.warning(`SMS পাঠানো যায়নি: ${e?.message ?? "অজানা সমস্যা"}`));
}

/**
 * হাজিরা সেভ হওয়ার পর নতুন উপস্থিতদের SMS পাঠায়। একই শুটিংয়ে একজনের কাছে একবারই যায়
 * (সার্ভারে attendance_sms_log দিয়ে চেক হয়)। SMS ব্যর্থ হলেও হাজিরা আটকায় না।
 */
export function notifyAttendanceSms(shootingId: string | null | undefined, memberIds: string[]) {
  if (!shootingId || memberIds.length === 0) return;
  sendAttendanceSms({ data: { shootingId, memberIds } })
    .then((res) => {
      if (res.sent > 0) toast.success(`${toBn(res.sent)} জনকে হাজিরার SMS পাঠানো হয়েছে`);
      if (res.failed > 0) toast.warning(`${toBn(res.failed)} জনের SMS যায়নি — ${res.errors[0] ?? ""}`);
    })
    .catch((e: Error) => toast.warning(`হাজিরার SMS পাঠানো যায়নি: ${e?.message ?? "অজানা সমস্যা"}`));
}
