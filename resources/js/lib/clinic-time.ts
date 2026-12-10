/** Clinic time zone from the server config (CLINIC_TIMEZONE), injected by the page shell. */
export const clinicTimeZone =
  document.querySelector<HTMLMetaElement>('meta[name="clinic-timezone"]')?.content || "Asia/Dhaka";

/** Offset (ms) of a time zone from UTC at a given instant. */
function offsetMs(instant: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(new Date(instant))
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - instant;
}

/** "2030-03-10" + "10:30" in the clinic's time zone → UTC ISO string for the API. */
export function clinicToUtcIso(date: string, time: string, timeZone = clinicTimeZone) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  return new Date(guess - offsetMs(guess, timeZone)).toISOString();
}

/** Today's date in the clinic's time zone, "yyyy-MM-dd". */
export function clinicToday(timeZone = clinicTimeZone) {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

/** "14:30" → "2:30 PM" */
export function fmtSlot(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
