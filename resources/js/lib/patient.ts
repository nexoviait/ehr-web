import type { Profile } from "@/types/api";

/** Whole years from a date of birth (YYYY-MM-DD), or null when missing or implausible. */
export function ageOf(dob?: string | null) {
  if (!dob) return null;
  const d = new Date(`${dob.slice(0, 10)}T00:00:00`);
  const now = new Date();
  let years = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) years--;
  return years >= 0 && years < 130 ? years : null;
}

/** "Male · 36 y · O+" for list rows and headers; empty when nothing is recorded. */
export function demographics(p?: Profile | null) {
  const age = ageOf(p?.date_of_birth);
  return [p?.gender, age != null ? `${age} y` : null, p?.blood_group].filter(Boolean).join(" · ");
}

/** BMI with the WHO band, or a prompt to check figures that can't be a real person's. */
export function bmiOf(p?: Profile | null): { value: string; hint: string; tone: "good" | "warn" | "bad" } | null {
  const h = p?.height_cm, w = p?.weight_kg;
  if (h == null || w == null) return null;
  if (h < 50 || h > 250 || w < 2 || w > 300) return { value: "Check", hint: "Height or weight looks wrong", tone: "warn" };
  const bmi = w / (h / 100) ** 2;
  const [hint, tone]: [string, "good" | "warn" | "bad"] = bmi < 18.5 ? ["Underweight", "warn"] : bmi < 25 ? ["Healthy range", "good"] : bmi < 30 ? ["Overweight", "warn"] : ["Obese", "bad"];
  return { value: bmi.toFixed(1), hint, tone };
}
