import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const KEY = ["client-phones"];
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** যেকোনো ফরম্যাটের বাংলাদেশী নাম্বার → 01XXXXXXXXX; সঠিক না হলে null */
export function toLocalBdPhone(raw: string): string | null {
  const digits = raw.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d))).replace(/\D/g, "");
  const local = digits.replace(/^(?:00)?880?(?=1\d{9}$)/, "0");
  return /^01[3-9]\d{8}$/.test(local) ? local : null;
}

function friendlyError(message: string) {
  return /phone/.test(message) && /column|schema cache/i.test(message)
    ? "ডাটাবেসে নাম্বারের ঘর নেই — Supabase এ নতুন SQL মাইগ্রেশন চালান"
    : message;
}

/** চ্যানেলের নাম → ক্লায়েন্টের মোবাইল নাম্বার */
export function useClientPhones() {
  return useQuery({
    queryKey: KEY,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from("channels").select("name, phone");
      if (error) throw new Error(friendlyError(error.message));
      return Object.fromEntries((data ?? []).map((c) => [c.name, c.phone])) as Record<string, string | null>;
    },
  });
}

export function useSaveClientPhone(channel: string) {
  const qc = useQueryClient();
  return useMutation({
    /** খালি দিলে নাম্বার মুছে যায় */
    mutationFn: async (raw: string) => {
      const phone = raw.trim() ? toLocalBdPhone(raw) : null;
      if (raw.trim() && !phone) throw new Error("সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন");
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("লগইন প্রয়োজন");
      const { data, error } = await supabase
        .from("channels")
        .update({ phone })
        .eq("owner_id", u.user.id)
        .eq("name", channel)
        .select("id");
      if (error) throw new Error(friendlyError(error.message));
      if (!data?.length) throw new Error("চ্যানেল পাওয়া যায়নি");
      return phone;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
