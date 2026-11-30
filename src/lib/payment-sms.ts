import { toast } from "sonner";
import { sendPaymentSms } from "@/lib/bulk-sms.functions";
import { bnDate } from "@/lib/format";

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
