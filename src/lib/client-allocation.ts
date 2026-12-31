type Shooting = { id: string; shoot_date: string; contract_amount: number | null };

/**
 * মোট প্রাপ্ত টাকা পুরাতন শুটিং থেকে শুরু করে ভাগ করে (FIFO)।
 * ক্লায়েন্ট হিসাব পেজ ও ক্লায়েন্ট SMS দুটোই এটা ব্যবহার করে, তাই হিসাব সবসময় মেলে।
 */
export function allocateClientPayments(shootings: Shooting[], totalReceived: number): Map<string, number> {
  const paid = new Map<string, number>();
  let pool = totalReceived;
  for (const s of [...shootings].sort((a, b) => a.shoot_date.localeCompare(b.shoot_date))) {
    const apply = Math.max(0, Math.min(pool, Number(s.contract_amount ?? 0)));
    paid.set(s.id, apply);
    pool -= apply;
  }
  return paid;
}

/**
 * unpaid: কয়টি শুটিংয়ের টাকা (পুরো বা আংশিক) বাকি।
 * partialPaid: তার মধ্যে যেটির আংশিক দেওয়া, সেটিতে কত দেওয়া হয়েছে (না থাকলে 0)।
 * পুরাতন থেকে ভাগ হয় বলে একসাথে একটির বেশি শুটিং আংশিক হয় না।
 */
export function summarizeClientDues(shootings: Shooting[], totalReceived: number) {
  const paid = allocateClientPayments(shootings, totalReceived);
  const due = shootings.filter((s) => Number(s.contract_amount ?? 0) > (paid.get(s.id) ?? 0));
  return {
    unpaid: due.length,
    partialPaid: due.reduce((sum, s) => sum + (paid.get(s.id) ?? 0), 0),
  };
}
