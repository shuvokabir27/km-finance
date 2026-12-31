import { toast } from "sonner";
import { clientSms, sendAttendanceSms, sendClientShootingSms, sendPaymentSms } from "@/lib/bulk-sms.functions";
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

/**
 * ক্লায়েন্ট চ্যানেলের নতুন শুটিং যোগ হওয়ার পর ক্লায়েন্টকে মোট হিসাবের SMS পাঠায়।
 * SMS ব্যর্থ হলেও শুটিং আটকায় না।
 */
export function notifyClientShootingSms(shootingId: string) {
  sendClientShootingSms({ data: { shootingId } })
    .then((res) => {
      if (res.sent) toast.success("ক্লায়েন্টকে হিসাবের SMS পাঠানো হয়েছে");
      else if (res.reason) toast.warning(`ক্লায়েন্টের SMS যায়নি: ${res.reason}`);
    })
    .catch((e: Error) => toast.warning(`ক্লায়েন্টের SMS পাঠানো যায়নি: ${e?.message ?? "অজানা সমস্যা"}`));
}

/**
 * ক্লায়েন্টের পেমেন্ট সেভ হওয়ার পর তাকে প্রাপ্তির SMS পাঠায়।
 * SMS ব্যর্থ হলেও পেমেন্ট আটকায় না।
 */
export function notifyClientPaymentSms(channel: string, paymentId: string) {
  clientSms({ data: { channel, paymentId, send: true } })
    .then((res) => {
      if (res.ok) toast.success("ক্লায়েন্টকে পেমেন্টের SMS পাঠানো হয়েছে");
      else if (res.reason) toast.warning(`ক্লায়েন্টের SMS যায়নি: ${res.reason}`);
    })
    .catch((e: Error) => toast.warning(`ক্লায়েন্টের SMS পাঠানো যায়নি: ${e?.message ?? "অজানা সমস্যা"}`));
}
