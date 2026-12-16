import { useEffect, useRef } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/** ৫ মিনিট কোনো কাজ না করলে (বা ট্যাব বন্ধ/লুকানো থাকলে) অ্যাডমিন অটো লগআউট হবে। */
export const IDLE_TIMEOUT_MS = 5 * 60 * 1000;

// সব ট্যাব একই টাইমস্ট্যাম্প শেয়ার করে, তাই এক ট্যাবে কাজ করলে অন্য ট্যাবও সচল থাকে।
const STORAGE_KEY = "km:admin-last-activity";
const WRITE_THROTTLE_MS = 5_000;
const CHECK_INTERVAL_MS = 15_000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "scroll", "mousemove"] as const;

function readLastActivity(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function writeLastActivity(ts: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(ts));
  } catch {
    /* storage unavailable */
  }
}

export function clearIdleActivity() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * ড্যাশবোর্ডে ঢোকার আগে চেক করে: শেষ কাজের পর ৫ মিনিটের বেশি পার হলে true দেয়।
 * নতুন করে লগইন করলে (last_sign_in_at শেষ কাজের পরে) পুরনো টাইমস্ট্যাম্প ধরা হয় না।
 */
export function isIdleExpired(user: User): boolean {
  const last = readLastActivity();
  const signedInAt = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : 0;
  const expired = last !== null && signedInAt <= last && Date.now() - last > IDLE_TIMEOUT_MS;
  if (!expired) writeLastActivity(Date.now());
  return expired;
}

export type IdleLogoutReason = "idle" | "signed-out";

export function useIdleLogout(onLogout: (reason: IdleLogoutReason) => void) {
  const onLogoutRef = useRef(onLogout);
  onLogoutRef.current = onLogout;

  useEffect(() => {
    let lastWrite = 0;
    let done = false;

    const markActive = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastWrite < WRITE_THROTTLE_MS) return;
      lastWrite = now;
      writeLastActivity(now);
    };

    const check = async () => {
      if (done) return;
      const last = readLastActivity();
      if (last === null || Date.now() - last <= IDLE_TIMEOUT_MS) return;
      done = true;
      clearIdleActivity();
      await supabase.auth.signOut();
      onLogoutRef.current("idle");
    };

    const onVisibility = () => {
      // ট্যাবে ফিরে এলে আগে চেক, তারপর সচল ধরা হবে
      void check().then(() => {
        if (!done && document.visibilityState === "visible") markActive();
      });
    };

    writeLastActivity(Date.now());
    lastWrite = Date.now();

    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, markActive, { passive: true }));
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onVisibility);
    const interval = window.setInterval(() => void check(), CHECK_INTERVAL_MS);

    // অন্য ট্যাবে অটো লগআউট হলে এই ট্যাবও লগইন পেজে চলে যাবে
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && !done) {
        done = true;
        onLogoutRef.current("signed-out");
      }
    });

    return () => {
      sub.subscription.unsubscribe();
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, markActive));
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onVisibility);
      window.clearInterval(interval);
    };
  }, []);
}
