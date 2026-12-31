import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { summarizeClientDues } from "@/lib/client-allocation";
import { fillSmsTemplate, resolveSmsTemplates, smsShortName } from "@/lib/sms-templates";

function normalizeBd(m: string) {
  const digits = (m || "").replace(/\D/g, "");
  if (!digits) return "";
  // accept 11-digit (01XXXXXXXXX) or 13-digit (8801XXXXXXXXX)
  if (digits.length === 11 && digits.startsWith("0")) return `880${digits.slice(1)}`;
  if (digits.length === 13 && digits.startsWith("880")) return digits;
  if (digits.length === 10 && digits.startsWith("1")) return `880${digits}`;
  return "";
}

async function sendOne(mobile: string, message: string) {
  const apiKey = process.env.BULKSMSBD_API_KEY;
  const senderId = process.env.BULKSMSBD_SENDER_ID;
  if (!apiKey || !senderId) throw new Error("SMS provider not configured");
  const body = new URLSearchParams();
  body.set("api_key", apiKey);
  body.set("type", /[^\x00-\x7F]/.test(message) ? "unicode" : "text");
  body.set("number", mobile);
  body.set("senderid", senderId);
  body.set("message", message);
  const res = await fetch("https://bulksmsbd.net/api/smsapi", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body,
  });
  const text = await res.text();
  let parsed: any = null;
  try { parsed = JSON.parse(text); } catch {}
  const code = parsed?.response_code;
  if (!res.ok || code !== 202) {
    const errMsg = parsed?.error_message || parsed?.success_message || parsed?.message || text || `HTTP ${res.status}`;
    throw new Error(errMsg);
  }
}

export const sendBulkSmsToMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { memberIds: string[]; message: string }) => d)
  .handler(async ({ data, context }) => {
    const message = (data.message || "").trim();
    if (!message) throw new Error("ম্যাসেজ লিখুন");
    if (message.length > 1000) throw new Error("ম্যাসেজ অনেক বড়");
    if (!data.memberIds?.length) throw new Error("কমপক্ষে একজন সদস্য সিলেক্ট করুন");

    const { supabase } = context;
    const { data: members, error } = await supabase
      .from("members")
      .select("id,name,phone,share_token,share_enabled")
      .in("id", data.memberIds);
    if (error) throw new Error(error.message);

    const siteUrl = (
      process.env.SITE_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")
    ).replace(/\/$/, "");
    const wantsProfile = /\{প্রোফাইল\}|\{profile\}/i.test(message);

    // If the template includes a profile link, ensure share is enabled with a token
    if (wantsProfile) {
      const { randomBytes } = await import("crypto");
      for (const m of members ?? []) {
        const token = m.share_token || randomBytes(12).toString("hex");
        if (!m.share_enabled || !m.share_token) {
          await supabase
            .from("members")
            .update({ share_enabled: true, share_token: token })
            .eq("id", m.id);
          m.share_enabled = true;
          m.share_token = token;
        }
      }
    }

    // Total balance (general + every shared-channel tab) when template asks for it
    const wantsBalance = /\{ব্যালেন্স\}|\{balance\}/i.test(message);
    const balances = new Map<string, number>();
    if (wantsBalance) {
      const { data: sharedChannels } = await supabase
        .from("channels")
        .select("id")
        .eq("is_shared", true);
      for (const m of members ?? []) {
        let total = 0;
        const { data: gen } = await supabase.rpc("member_balance", { _member_id: m.id, _channel_id: null });
        total += Number(gen ?? 0);
        for (const c of sharedChannels ?? []) {
          const { data: ch } = await supabase.rpc("member_balance", {
            _member_id: m.id,
            _channel_id: c.id,
          });
          total += Number(ch ?? 0);
        }
        balances.set(m.id, total);
      }
    }

    const fmtTaka = (n: number) => `${Math.round(n).toLocaleString("en-US")} Taka`;

    const personalize = (m: { id: string; name: string; share_token: string | null }) => {
      const link = `${siteUrl}/p/${m.id}?t=${m.share_token ?? ""}`;
      const bal = fmtTaka(balances.get(m.id) ?? 0);
      return message
        .replace(/\{নাম\}/g, m.name)
        .replace(/\{name\}/gi, m.name)
        .replace(/\{ব্যালেন্স\}/g, bal)
        .replace(/\{balance\}/gi, bal)
        .replace(/\{প্রোফাইল\}/g, link)
        .replace(/\{profile\}/gi, link);
    };

    const results: { id: string; name: string; phone: string | null; ok: boolean; error?: string }[] = [];
    for (const m of members ?? []) {
      const intl = normalizeBd(m.phone || "");
      if (!intl) {
        results.push({ id: m.id, name: m.name, phone: m.phone, ok: false, error: "অবৈধ মোবাইল নাম্বার" });
        continue;
      }
      try {
        await sendOne(intl, personalize(m));
        results.push({ id: m.id, name: m.name, phone: m.phone, ok: true });
      } catch (e: any) {
        results.push({ id: m.id, name: m.name, phone: m.phone, ok: false, error: e?.message || "ব্যর্থ" });
      }
    }
    const sent = results.filter((r) => r.ok).length;
    const failed = results.length - sent;
    return { sent, failed, results };
  });

export const getBulkSmsBalance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const apiKey = process.env.BULKSMSBD_API_KEY;
    const senderId = process.env.BULKSMSBD_SENDER_ID;
    if (!apiKey) throw new Error("SMS provider not configured");
    const url = `https://bulksmsbd.net/api/getBalanceApi?api_key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url);
    const text = await res.text();
    let parsed: any = null;
    try { parsed = JSON.parse(text); } catch {}
    return { senderId, raw: text, parsed };
  });

export const sendMemberBalanceSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { memberId: string; customMessage?: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: member, error } = await supabase
      .from("members")
      .select("id, name, phone, share_token, share_enabled")
      .eq("id", data.memberId)
      .maybeSingle();

    if (error || !member) throw new Error("সদস্য পাওয়া যায়নি");
    if (!member.phone) throw new Error(`${member.name}-এর কোনো মোবাইল নাম্বার দেওয়া নেই`);

    const intl = normalizeBd(member.phone);
    if (!intl) throw new Error("মোবাইল নাম্বার সঠিক নয় (১১ ডিজিটের বাংলাদেশী নাম্বার দিন)");

    // Calculate total balance (general + shared channels)
    let total = 0;
    const { data: gen } = await supabase.rpc("member_balance", {
      _member_id: member.id,
      _channel_id: null,
    });
    total += Number(gen ?? 0);

    const { data: sharedChannels } = await supabase
      .from("channels")
      .select("id")
      .eq("is_shared", true);

    for (const c of sharedChannels ?? []) {
      const { data: ch } = await supabase.rpc("member_balance", {
        _member_id: member.id,
        _channel_id: c.id,
      });
      total += Number(ch ?? 0);
    }

    const fmtTaka = `${Math.round(total).toLocaleString("en-US")} Taka`;
    const message =
      (data.customMessage || "").trim() ||
      fillSmsTemplate(
        resolveSmsTemplates((await supabase.auth.getUser()).data.user?.user_metadata?.sms_templates).balance,
        { "নাম": smsShortName(member.name), "পুরো নাম": member.name, "ব্যালেন্স": fmtTaka },
      );

    await sendOne(intl, message);

    return {
      ok: true,
      name: member.name,
      phone: member.phone,
      balance: total,
      formattedBalance: fmtTaka,
      message,
    };
  });
// ---------------------------------------------------------------------------
// পেমেন্ট নোটিফিকেশন SMS — প্রতিটি পেমেন্টের পর সদস্যের নাম্বারে ছোট মেসেজ
// ফরম্যাট সেটিংস থেকে বদলানো যায় (lib/sms-templates.ts)
// ---------------------------------------------------------------------------
const PAY_METHOD_BN: Record<string, string> = {
  cash: "ক্যাশ",
  bkash: "বিকাশ",
  nagad: "নগদ",
  rocket: "রকেট",
  upay: "উপায়",
  bank: "ব্যাংক",
};

export const sendPaymentSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { memberId: string; amount: number; method?: string | null; dateLabel?: string }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d?.memberId ?? "")) throw new Error("সদস্য সঠিক নয়");
    const amount = Number(d.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("টাকার পরিমাণ সঠিক নয়");
    return {
      memberId: d.memberId,
      amount,
      method: d.method ?? "cash",
      dateLabel: (d.dateLabel ?? "").slice(0, 40),
    };
  })
  .handler(async ({ data, context }) => {
    const { data: member } = await context.supabase
      .from("members")
      .select("name, phone")
      .eq("id", data.memberId)
      .maybeSingle();
    if (!member) return { sent: false, reason: "সদস্য পাওয়া যায়নি" };
    const intl = normalizeBd(member.phone ?? "");
    if (!intl) return { sent: false, reason: `${member.name}-এর সঠিক মোবাইল নাম্বার নেই` };

    // অ্যাডমিনের সেভ করা ফরম্যাট
    const { data: auth } = await context.supabase.auth.getUser();
    const templates = resolveSmsTemplates(auth.user?.user_metadata?.sms_templates);
    const tpl = data.method === "cash" ? templates.payment_cash : templates.payment;

    const amt = Math.round(data.amount * 100) / 100;
    const message = fillSmsTemplate(tpl, {
      "নাম": smsShortName(member.name),
      "পুরো নাম": member.name,
      "টাকা": amt.toLocaleString("en-IN"),
      "মাধ্যম": PAY_METHOD_BN[data.method] ?? data.method,
      "তারিখ": data.dateLabel,
    });

    await sendOne(intl, message);
    return { sent: true, message };
  });

// ---------------------------------------------------------------------------
// হাজিরা SMS — হাজিরা সেভ হলে নতুন উপস্থিত সদস্যদের ছোট মেসেজ।
// attendance_sms_log টেবিলে (member_id, shooting_id) ইউনিক — তাই একই শুটিংয়ে
// একজনের কাছে কখনো দুইবার মেসেজ যায় না (এডিট, আবার সেভ, অন্য ট্যাব — সব ক্ষেত্রে)।
// ---------------------------------------------------------------------------
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bnDigits = (s: string) => s.replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
const UUID_RE = /^[0-9a-f-]{36}$/i;

export const sendAttendanceSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { shootingId: string; memberIds: string[] }) => {
    if (!UUID_RE.test(d?.shootingId ?? "")) throw new Error("শুটিং সঠিক নয়");
    const memberIds = Array.from(new Set((d.memberIds ?? []).filter((id) => UUID_RE.test(id)))).slice(0, 200);
    return { shootingId: d.shootingId, memberIds };
  })
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const empty = { sent: 0, failed: 0, skipped: 0, errors: [] as string[] };
    if (data.memberIds.length === 0) return empty;

    const { data: shooting } = await supabase
      .from("shootings")
      .select("id, name, shoot_date")
      .eq("id", data.shootingId)
      .maybeSingle();
    if (!shooting) return { ...empty, errors: ["শুটিং পাওয়া যায়নি"] };

    // শুধু যাদের এই শুটিংয়ে সত্যিই উপস্থিত হিসেবে হাজিরা আছে
    const { data: att, error: attErr } = await supabase
      .from("attendance")
      .select("member_id")
      .eq("shooting_id", shooting.id)
      .eq("present", true)
      .in("member_id", data.memberIds);
    if (attErr) throw new Error(attErr.message);
    const presentIds = (att ?? []).map((r) => r.member_id as string);
    if (presentIds.length === 0) return empty;

    // লগে নতুন সারি ঢুকলে তবেই পাঠানো হবে; আগে থেকে থাকলে বাদ
    const { data: u } = await supabase.auth.getUser();
    const { data: inserted, error: logErr } = await (supabase as any)
      .from("attendance_sms_log")
      .upsert(
        presentIds.map((member_id) => ({ owner_id: u.user?.id, member_id, shooting_id: shooting.id })),
        { onConflict: "member_id,shooting_id", ignoreDuplicates: true },
      )
      .select("member_id");
    if (logErr) {
      throw new Error(
        /attendance_sms_log/.test(logErr.message)
          ? "attendance_sms_log টেবিল নেই — Supabase এ নতুন SQL মাইগ্রেশন চালান"
          : logErr.message,
      );
    }
    const toSend = ((inserted ?? []) as { member_id: string }[]).map((r) => r.member_id);
    const skipped = presentIds.length - toSend.length;
    if (toSend.length === 0) return { ...empty, skipped };

    const { data: members } = await supabase.from("members").select("id, name, phone").in("id", toSend);
    const templates = resolveSmsTemplates(u.user?.user_metadata?.sms_templates);
    const [y, m, d] = String(shooting.shoot_date).split("-");
    const dateLabel = bnDigits(`${d}/${m}/${y}`);

    let sent = 0;
    const errors: string[] = [];
    const unsent: string[] = [];
    for (const mem of members ?? []) {
      const intl = normalizeBd(mem.phone ?? "");
      if (!intl) {
        errors.push(`${mem.name}: মোবাইল নাম্বার নেই/সঠিক নয়`);
        unsent.push(mem.id);
        continue;
      }
      const message = fillSmsTemplate(templates.attendance, {
        "নাম": smsShortName(mem.name),
        "পুরো নাম": mem.name,
        "শুটিং": shooting.name,
        "তারিখ": dateLabel,
      });
      try {
        await sendOne(intl, message);
        sent++;
      } catch (e: any) {
        errors.push(`${mem.name}: ${e?.message || "ব্যর্থ"}`);
        unsent.push(mem.id);
      }
    }

    // যাদের যায়নি তাদের লগ মুছে দিই, যাতে পরে আবার চেষ্টা করা যায়
    if (unsent.length) {
      await (supabase as any)
        .from("attendance_sms_log")
        .delete()
        .eq("shooting_id", shooting.id)
        .in("member_id", unsent);
    }

    return { sent, failed: errors.length, skipped, errors };
  });

// ---------------------------------------------------------------------------
// ক্লায়েন্ট SMS — সর্বশেষ শুটিং, শেষ পেমেন্ট ও বকেয়ার হিসাব।
// নতুন শুটিং বা পেমেন্ট যোগ হলে নিজে থেকে যায়, আর ক্লায়েন্ট হিসাব পেজ থেকে যেকোনো সময় পাঠানো যায়।
// ---------------------------------------------------------------------------
const clientDbError = (message: string) =>
  new Error(
    /client_sms_at|phone/.test(message)
      ? "ডাটাবেসে নতুন ঘর নেই — Supabase এ নতুন SQL মাইগ্রেশন চালান"
      : message,
  );

type ClientSms = { ok: true; intl: string; phone: string; message: string } | { ok: false; reason?: string };

/**
 * paymentId দিলে সেই পেমেন্টের প্রাপ্তি SMS, shootingId দিলে নতুন শুটিংয়ের SMS,
 * কোনোটাই না দিলে বকেয়ার SMS।
 */
async function buildClientSms(
  supabase: SupabaseClient<Database>,
  { ownerId, channel, shootingId, paymentId }: {
    ownerId: string;
    channel: string;
    shootingId?: string;
    paymentId?: string;
  },
): Promise<ClientSms> {
  const { data: client, error: clientErr } = await supabase
    .from("channels")
    .select("name, phone, is_own, is_shared")
    .eq("owner_id", ownerId)
    .eq("name", channel)
    .maybeSingle();
  if (clientErr) throw clientDbError(clientErr.message);
  if (!client || client.is_own || client.is_shared) return { ok: false };
  const intl = normalizeBd(client.phone ?? "");
  if (!intl) {
    return { ok: false, reason: `${client.name}-এর মোবাইল নাম্বার নেই। ক্লায়েন্ট হিসাব পেজ থেকে যোগ করুন` };
  }

  // ক্লায়েন্ট হিসাব পেজের একই হিসাব, যাতে SMS ও পেজের টাকা সবসময় মেলে
  const { data: summary, error: sumErr } = await supabase.rpc("client_channel_summary");
  if (sumErr) throw new Error(sumErr.message);
  const total = (summary ?? []).find((r) => r.channel === client.name);
  if (!total) return { ok: false, reason: "ক্লায়েন্টের হিসাব পাওয়া যায়নি" };

  const { data: shootings, error: listErr } = await supabase
    .from("shootings")
    .select("id, name, shoot_date, contract_amount")
    .eq("owner_id", ownerId)
    .eq("channel", client.name)
    .order("shoot_date", { ascending: false });
  if (listErr) throw new Error(listErr.message);

  const dues = summarizeClientDues(shootings ?? [], Number(total.received_total));
  const { data: u } = await supabase.auth.getUser();
  const templates = resolveSmsTemplates(u.user?.user_metadata?.sms_templates);
  const money = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en-IN");
  const dateBn = (iso: string) => bnDigits(iso.slice(0, 10).split("-").reverse().join("/"));
  const common = {
    "ক্লায়েন্ট": client.name,
    "বাকি শুটিং": bnDigits(String(dues.unpaid)),
    "বকেয়া": money(Math.max(0, Number(total.due_total))),
  };
  const ready = (message: string): ClientSms => ({ ok: true, intl, phone: client.phone ?? "", message });

  if (paymentId) {
    const { data: payment, error } = await supabase
      .from("client_payments")
      .select("amount, method, received_at")
      .eq("id", paymentId)
      .eq("owner_id", ownerId)
      .eq("channel", client.name)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!payment) return { ok: false, reason: "পেমেন্ট পাওয়া যায়নি" };
    return ready(
      fillSmsTemplate(templates.client_payment, {
        ...common,
        "টাকা": money(Number(payment.amount)),
        "মাধ্যম": payment.method ?? "",
        "তারিখ": dateBn(payment.received_at),
      }),
    );
  }

  const { data: lastPay, error: payErr } = await supabase
    .from("client_payments")
    .select("amount")
    .eq("owner_id", ownerId)
    .eq("channel", client.name)
    .order("received_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (payErr) throw new Error(payErr.message);

  const account = {
    ...common,
    "মোট শুটিং": bnDigits(String(total.shooting_count)),
    "মোট বিল": money(Number(total.contract_total)),
    "পরিশোধ": money(Number(total.received_total)),
    "শেষ পেমেন্ট": lastPay
      ? `লাস্ট পেমেন্ট ${money(Number(lastPay.amount))} টাকা।`
      : "",
    "আংশিক": dues.partialPaid > 0 ? `এর মধ্যে ১টির আংশিক জমা ${money(dues.partialPaid)} টাকা।` : "",
  };
  if (!shootingId) return ready(fillSmsTemplate(templates.client_due, account));

  const shooting = shootings?.find((s) => s.id === shootingId);
  if (!shooting) return { ok: false, reason: "শুটিং পাওয়া যায়নি" };
  return ready(
    fillSmsTemplate(templates.client_shooting, {
      ...account,
      "শুটিং": shooting.name,
      "তারিখ": dateBn(shooting.shoot_date),
      "চুক্তি": money(Number(shooting.contract_amount ?? 0)),
    }),
  );
}

/** নতুন শুটিংয়ের SMS। shootings.client_sms_at দিয়ে চেক হয়, তাই একই শুটিংয়ে দুইবার যায় না। */
export const sendClientShootingSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { shootingId: string }) => {
    if (!UUID_RE.test(d?.shootingId ?? "")) throw new Error("শুটিং সঠিক নয়");
    return { shootingId: d.shootingId };
  })
  .handler(async ({ data, context }): Promise<{ sent: boolean; reason?: string }> => {
    const { supabase } = context;
    const { data: shooting, error } = await supabase
      .from("shootings")
      .select("id, channel, owner_id")
      .eq("id", data.shootingId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!shooting?.channel) return { sent: false, reason: "শুটিং বা চ্যানেল পাওয়া যায়নি" };

    const sms = await buildClientSms(supabase, {
      ownerId: shooting.owner_id,
      channel: shooting.channel,
      shootingId: shooting.id,
    });
    if (!sms.ok) return { sent: false, reason: sms.reason };

    // আগে চিহ্ন দিই, তারপর পাঠাই — একসাথে দুইবার কল হলেও একটাই যাবে
    const { data: claimed, error: claimErr } = await supabase
      .from("shootings")
      .update({ client_sms_at: new Date().toISOString() })
      .eq("id", shooting.id)
      .is("client_sms_at", null)
      .select("id");
    if (claimErr) throw clientDbError(claimErr.message);
    if (!claimed?.length) return { sent: false };

    try {
      await sendOne(sms.intl, sms.message);
    } catch (e) {
      await supabase.from("shootings").update({ client_sms_at: null }).eq("id", shooting.id);
      throw e;
    }
    return { sent: true };
  });

/**
 * বকেয়া হিসাব, অথবা paymentId দিলে সেই পেমেন্টের প্রাপ্তি SMS।
 * send: false দিলে শুধু প্রিভিউ, কিছু পাঠায় না।
 */
export const clientSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { channel: string; paymentId?: string; send: boolean }) => {
    const channel = String(d?.channel ?? "").trim();
    if (!channel) throw new Error("ক্লায়েন্ট সঠিক নয়");
    if (d.paymentId !== undefined && !UUID_RE.test(d.paymentId)) throw new Error("পেমেন্ট সঠিক নয়");
    return { channel, paymentId: d.paymentId, send: d.send === true };
  })
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw new Error("লগইন প্রয়োজন");
    const sms = await buildClientSms(supabase, {
      ownerId: u.user.id,
      channel: data.channel,
      paymentId: data.paymentId,
    });
    if (!sms.ok) return { ok: false as const, reason: sms.reason };
    if (data.send) await sendOne(sms.intl, sms.message);
    return { ok: true as const, phone: sms.phone, message: sms.message };
  });
