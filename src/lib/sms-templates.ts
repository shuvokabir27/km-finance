/**
 * সব SMS ফরম্যাট (টেমপ্লেট) এক জায়গায়।
 * অ্যাডমিন সেটিংস থেকে এগুলো বদলাতে পারেন — অ্যাডমিন অ্যাকাউন্টের user_metadata.sms_templates এ সেভ হয়।
 * টেমপ্লেটে {নাম}, {টাকা} এর মতো ঘর লিখলে পাঠানোর সময় আসল মান বসে যায়।
 */

export type SmsTemplateKey = "payment" | "payment_cash" | "attendance" | "balance" | "due_reminder" | "all_paid" | "client_shooting" | "client_due" | "client_payment";

export type SmsTemplates = Record<SmsTemplateKey, string>;

type Meta = {
  label: string;
  description: string;
  placeholders: { key: string; desc: string; sample: string }[];
  default: string;
};

export const SMS_TEMPLATE_META: Record<SmsTemplateKey, Meta> = {
  payment: {
    label: "পেমেন্ট SMS (বিকাশ/নগদ/ব্যাংক…)",
    description: "ক্যাশ ছাড়া অন্য মাধ্যমে পেমেন্ট করলে সদস্যের কাছে যায়",
    placeholders: [
      { key: "নাম", desc: "শর্ট নাম", sample: "Bayzid" },
      { key: "পুরো নাম", desc: "সদস্যের পুরো নাম", sample: "Bayzid Hasan" },
      { key: "টাকা", desc: "পেমেন্টের পরিমাণ", sample: "1,600" },
      { key: "মাধ্যম", desc: "বিকাশ/নগদ/ব্যাংক…", sample: "বিকাশ" },
      { key: "তারিখ", desc: "পেমেন্টের তারিখ", sample: "৩০/১১/২০২৬" },
    ],
    default: "প্রিয় {নাম}, আপনার {মাধ্যম} এ {টাকা} টাকা দেওয়া হয়েছে।",
  },
  payment_cash: {
    label: "পেমেন্ট SMS (ক্যাশ)",
    description: "ক্যাশে পেমেন্ট করলে সদস্যের কাছে যায়",
    placeholders: [
      { key: "নাম", desc: "শর্ট নাম", sample: "Emon" },
      { key: "পুরো নাম", desc: "সদস্যের পুরো নাম", sample: "Emon Molla" },
      { key: "টাকা", desc: "পেমেন্টের পরিমাণ", sample: "1,000" },
      { key: "তারিখ", desc: "পেমেন্টের তারিখ", sample: "৩০/১১/২০২৬" },
    ],
    default: "প্রিয় {নাম}, আপনাকে ক্যাশ {টাকা} টাকা দেওয়া হয়েছে।",
  },
  attendance: {
    label: "হাজিরা SMS",
    description: "হাজিরা সেভ হলে নতুন উপস্থিত সদস্যের কাছে যায় (একই শুটিংয়ে একজনের কাছে একবারই)",
    placeholders: [
      { key: "নাম", desc: "শর্ট নাম", sample: "Sojib" },
      { key: "পুরো নাম", desc: "সদস্যের পুরো নাম", sample: "Sojib Mazi" },
      { key: "শুটিং", desc: "শুটিংয়ের নাম", sample: "ঈদ নাটক" },
      { key: "তারিখ", desc: "শুটিংয়ের তারিখ", sample: "১৬/১২/২০২৬" },
    ],
    default:
      "প্রিয় {নাম}, কুয়াকাটা মাল্টিমিডিয়ার \"{শুটিং}\" শুটিংয়ে ({তারিখ}) আপনার হাজিরা যুক্ত হয়েছে। ধন্যবাদ!",
  },
  balance: {
    label: "ব্যালেন্স SMS",
    description: "সদস্য পেজ থেকে ব্যালেন্স SMS পাঠালে",
    placeholders: [
      { key: "নাম", desc: "শর্ট নাম", sample: "Kabir" },
      { key: "পুরো নাম", desc: "সদস্যের পুরো নাম", sample: "Kabir Hossen Shuvo" },
      { key: "ব্যালেন্স", desc: "বর্তমান ব্যালেন্স", sample: "2,500 Taka" },
    ],
    default: "Kuakata Multimedia: প্রিয় {পুরো নাম}, আপনার বর্তমান একাউন্ট ব্যালেন্স: {ব্যালেন্স}। ধন্যবাদ।",
  },
  due_reminder: {
    label: "বকেয়া রিমাইন্ডার SMS",
    description: "ড্যাশবোর্ডের বকেয়া তালিকা থেকে যাদের বকেয়া আছে তাদের পাঠালে",
    placeholders: [
      { key: "নাম", desc: "শর্ট নাম", sample: "Sojib" },
      { key: "পুরো নাম", desc: "সদস্যের পুরো নাম", sample: "Sojib Mazi" },
      { key: "বকেয়া", desc: "বকেয়া টাকা", sample: "৩,৪০০" },
      { key: "শেষ পেমেন্ট", desc: "সর্বশেষ পেমেন্টের লাইন", sample: "সর্বশেষ পেমেন্ট: ৮০০ টাকা, তারিখ ২৯/১১/২০২৬।" },
      { key: "প্রোফাইল", desc: "সদস্যের হিসাবের লিংক", sample: "https://…/p/…" },
    ],
    default:
      "প্রিয় {পুরো নাম}, কুয়াকাটা মাল্টিমিডিয়াতে আপনার বকেয়া {বকেয়া} টাকা। {শেষ পেমেন্ট} বিস্তারিত: {প্রোফাইল} - কুয়াকাটা মাল্টিমিডিয়া ফাইন্যান্স",
  },
  all_paid: {
    label: "সব পরিশোধিত SMS",
    description: "ড্যাশবোর্ডের তালিকা থেকে যাদের বকেয়া নেই তাদের পাঠালে",
    placeholders: [
      { key: "নাম", desc: "শর্ট নাম", sample: "Raj" },
      { key: "পুরো নাম", desc: "সদস্যের পুরো নাম", sample: "Raj Ahmed" },
      { key: "প্রোফাইল", desc: "সদস্যের হিসাবের লিংক", sample: "https://…/p/…" },
    ],
    default:
      "প্রিয় {পুরো নাম}, কুয়াকাটা মাল্টিমিডিয়াতে আপনার সকল ব্যালেন্স পেইড। বর্তমান ব্যালেন্স: ০ টাকা। ধন্যবাদ। বিস্তারিত: {প্রোফাইল} - কুয়াকাটা মাল্টিমিডিয়া ফাইন্যান্স",
  },
  client_shooting: {
    label: "ক্লায়েন্ট শুটিং SMS",
    description: "ক্লায়েন্টের নতুন শুটিং যোগ হলে মোট হিসাবসহ ক্লায়েন্টের কাছে যায়",
    placeholders: [
      { key: "ক্লায়েন্ট", desc: "ক্লায়েন্ট চ্যানেলের নাম", sample: "Rk1TV" },
      { key: "শুটিং", desc: "নতুন শুটিংয়ের নাম", sample: "ঈদ নাটক" },
      { key: "তারিখ", desc: "শুটিংয়ের তারিখ", sample: "৩১/১২/২০২৬" },
      { key: "চুক্তি", desc: "এই শুটিংয়ের চুক্তি মূল্য", sample: "15,000" },
      { key: "মোট শুটিং", desc: "মোট কয়টি শুটিং", sample: "১২" },
      { key: "মোট বিল", desc: "সব শুটিংয়ের মোট পাওনা", sample: "1,41,000" },
      { key: "পরিশোধ", desc: "এ পর্যন্ত মোট প্রাপ্ত", sample: "93,000" },
      { key: "শেষ পেমেন্ট", desc: "সর্বশেষ পেমেন্টের লাইন, পেমেন্ট না থাকলে খালি", sample: "লাস্ট পেমেন্ট 10,000 টাকা।" },
      { key: "বাকি শুটিং", desc: "কয়টি শুটিংয়ের টাকা বাকি", sample: "৪" },
      { key: "আংশিক", desc: "কোনো শুটিংয়ের আংশিক টাকা দেওয়া থাকলে তার লাইন, নইলে খালি", sample: "এর মধ্যে ১টির আংশিক জমা 3,000 টাকা।" },
      { key: "বকেয়া", desc: "বর্তমান বকেয়া", sample: "48,000" },
    ],
    default:
      "প্রিয় {ক্লায়েন্ট}, লাস্ট শুটিং \"{শুটিং}\" যুক্ত হয়েছে। মোট বকেয়া {বকেয়া} টাকা। - Kuakata Multimedia",
  },
  client_due: {
    label: "ক্লায়েন্ট বকেয়া SMS",
    description: "ক্লায়েন্ট হিসাব পেজ থেকে নিজে বকেয়ার SMS পাঠালে",
    placeholders: [
      { key: "ক্লায়েন্ট", desc: "ক্লায়েন্ট চ্যানেলের নাম", sample: "Rk1TV" },
      { key: "বকেয়া", desc: "বর্তমান বকেয়া", sample: "33,000" },
      { key: "শেষ পেমেন্ট", desc: "সর্বশেষ পেমেন্টের লাইন, পেমেন্ট না থাকলে খালি", sample: "লাস্ট পেমেন্ট 15,000 টাকা।" },
      { key: "বাকি শুটিং", desc: "কয়টি শুটিংয়ের টাকা বাকি", sample: "৩" },
      { key: "আংশিক", desc: "কোনো শুটিংয়ের আংশিক টাকা দেওয়া থাকলে তার লাইন, নইলে খালি", sample: "এর মধ্যে ১টির আংশিক জমা 3,000 টাকা।" },
      { key: "মোট শুটিং", desc: "মোট কয়টি শুটিং", sample: "১১" },
      { key: "মোট বিল", desc: "সব শুটিংয়ের মোট পাওনা", sample: "1,26,000" },
      { key: "পরিশোধ", desc: "এ পর্যন্ত মোট প্রাপ্ত", sample: "93,000" },
    ],
    default: "প্রিয় {ক্লায়েন্ট}, আপনার মোট বকেয়া {বকেয়া} টাকা। {শেষ পেমেন্ট} - Kuakata Multimedia",
  },
  client_payment: {
    label: "ক্লায়েন্ট পেমেন্ট SMS",
    description: "ক্লায়েন্ট টাকা জমা দিলে তার কাছে যায়; পেমেন্ট ইতিহাস থেকেও পাঠানো যায়",
    placeholders: [
      { key: "ক্লায়েন্ট", desc: "ক্লায়েন্ট চ্যানেলের নাম", sample: "Rk1TV" },
      { key: "টাকা", desc: "জমার পরিমাণ", sample: "15,000" },
      { key: "মাধ্যম", desc: "ক্যাশ/বিকাশ/নগদ…", sample: "বিকাশ" },
      { key: "তারিখ", desc: "জমার তারিখ", sample: "৩১/১২/২০২৬" },
      { key: "বাকি শুটিং", desc: "কয়টি শুটিংয়ের টাকা বাকি", sample: "৩" },
      { key: "বকেয়া", desc: "বর্তমান বকেয়া", sample: "33,000" },
    ],
    default: "প্রিয় {ক্লায়েন্ট}, আপনার {টাকা} টাকা পেমেন্ট পেয়েছি। মোট বকেয়া {বকেয়া} টাকা। - Kuakata Multimedia",
  },
};

export const SMS_TEMPLATE_KEYS = Object.keys(SMS_TEMPLATE_META) as SmsTemplateKey[];

export const DEFAULT_SMS_TEMPLATES: SmsTemplates = SMS_TEMPLATE_KEYS.reduce(
  (acc, k) => ({ ...acc, [k]: SMS_TEMPLATE_META[k].default }),
  {} as SmsTemplates,
);

/** user_metadata থেকে টেমপ্লেট পড়ে; খালি/না থাকলে ডিফল্ট */
export function resolveSmsTemplates(raw: unknown): SmsTemplates {
  const src = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<string, unknown>>;
  const out = { ...DEFAULT_SMS_TEMPLATES };
  for (const k of SMS_TEMPLATE_KEYS) {
    const v = src[k];
    if (typeof v === "string" && v.trim()) out[k] = v;
  }
  return out;
}

/** {ঘর} গুলোতে আসল মান বসায়; অতিরিক্ত ফাঁকা জায়গা পরিষ্কার করে */
export function fillSmsTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl
    .replace(/\{([^{}]+)\}/g, (m, key: string) => (key.trim() in vars ? vars[key.trim()] : m))
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** নমুনা মান দিয়ে প্রিভিউ */
export function previewSmsTemplate(key: SmsTemplateKey, tpl: string): string {
  const vars = Object.fromEntries(SMS_TEMPLATE_META[key].placeholders.map((p) => [p.key, p.sample]));
  return fillSmsTemplate(tpl, vars);
}

/** নামের প্রথম শব্দ (Md./মোঃ জাতীয় উপসর্গ বাদ দিয়ে) */
export function smsShortName(full: string): string {
  const skip = /^(md\.?|mohammad|mohammed|muhammad|mst\.?|mosammat|মোঃ|মো\.|মোছাঃ|মোসাম্মৎ|মুহাম্মদ|মোহাম্মদ)$/i;
  const words = (full || "").trim().split(/\s+/).filter(Boolean);
  return words.find((w) => !skip.test(w)) ?? words[0] ?? full;
}

/** বাংলা ইউনিকোড SMS: ১টি SMS = ৭০ অক্ষর, একাধিক হলে প্রতি অংশ ৬৭ */
export function smsPartCount(text: string): number {
  const unicode = /[^\x00-\x7F]/.test(text);
  const len = [...text].length;
  if (unicode) return len <= 70 ? 1 : Math.ceil(len / 67);
  return len <= 160 ? 1 : Math.ceil(len / 153);
}
