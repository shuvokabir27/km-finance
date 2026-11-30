const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBn(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

export function taka(n: number | string | null | undefined): string {
  const num = Number(n ?? 0);
  const formatted = num.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return `৳ ${formatted}`;
}

export function bnDate(d: string | Date): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return toBn(date.toLocaleDateString("en-GB"));
}

/** আজকের তারিখ (লোকাল সময় অনুযায়ী) — YYYY-MM-DD, ডেট ইনপুটের ডিফল্ট মান */
export function todayInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** বাছাই করা তারিখকে পেমেন্টের paid_at বানায় — আজ হলে এখনকার সময়, অন্য দিন হলে সেই দিনের বর্তমান সময় */
export function paidAtFromDate(date: string | null | undefined): string {
  const now = new Date();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return now.toISOString();
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds()).toISOString();
}
