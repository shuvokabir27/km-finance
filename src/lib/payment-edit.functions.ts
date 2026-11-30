import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const METHODS = ["cash", "bkash", "nagad", "rocket", "upay", "bank"] as const;
type PayMethod = (typeof METHODS)[number];

type Input = {
  pin: string;
  paymentId: string;
  amount: number;
  paidAt: string; // YYYY-MM-DD
  method: PayMethod;
  note: string | null;
  bankAccountNumber: string | null;
};

/**
 * পেমেন্ট এডিট — লগইন পিন সার্ভারে যাচাই করে তারপর আপডেট করা হয়।
 * পিন ভুল হলে কিছুই পরিবর্তন হয় না।
 */
export const updatePaymentWithPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: Input) => {
    if (!d || !/^\d{4}$/.test(d.pin ?? "")) throw new Error("৪ ডিজিটের লগইন পিন দিন");
    if (!/^[0-9a-f-]{36}$/i.test(d.paymentId ?? "")) throw new Error("পেমেন্ট সঠিক নয়");
    const amount = Number(d.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("সঠিক টাকার পরিমাণ দিন");
    if (!d.paidAt || Number.isNaN(Date.parse(d.paidAt))) throw new Error("সঠিক তারিখ দিন");
    if (!METHODS.includes(d.method)) throw new Error("পেমেন্ট মাধ্যম সঠিক নয়");
    return {
      pin: d.pin,
      paymentId: d.paymentId,
      amount,
      paidAt: new Date(d.paidAt).toISOString(),
      method: d.method,
      note: d.note?.trim() ? d.note.trim() : null,
      bankAccountNumber: d.bankAccountNumber?.trim() ? d.bankAccountNumber.trim() : null,
    };
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("শুধু অ্যাডমিন পেমেন্ট এডিট করতে পারবেন");

    // লগইন পিন যাচাই (এই অ্যাডমিনের নিজের পিন)
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cred } = await supabaseAdmin
      .from("admin_credentials")
      .select("mobile")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!cred?.mobile) throw new Error("আপনার লগইন পিন সেট করা নেই — সেটিংস থেকে পিন সেট করুন");
    const { data: matchedEmail } = await supabaseAdmin.rpc("find_email_by_mobile_pin", {
      _mobile: cred.mobile,
      _pin: data.pin,
    });
    if (!matchedEmail) throw new Error("পিন ভুল হয়েছে");

    const { data: updated, error } = await context.supabase
      .from("payments")
      .update({
        amount: data.amount,
        paid_at: data.paidAt,
        method: data.method,
        note: data.note,
        bank_account_number: data.method === "cash" ? null : data.bankAccountNumber,
      })
      .eq("id", data.paymentId)
      .select("id");
    if (error) throw new Error(error.message);
    if (!updated || updated.length === 0) throw new Error("পেমেন্ট পাওয়া যায়নি");
    return { ok: true };
  });
