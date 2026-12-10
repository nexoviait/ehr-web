import { CalendarCheck, CalendarX } from "lucide-react";
import { fmtDay } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "Valid until …" or "Expired — 3 months over" for prescriptions and test reports. */
export function ValidityBadge({ expiresAt, isExpired, className }: { expiresAt: string; isExpired: boolean; className?: string }) {
  const day = fmtClinicDay(expiresAt);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-bold",
        isExpired ? "bg-primary-soft text-primary" : "bg-success-soft text-success",
        className,
      )}
      title={isExpired ? `Expired on ${day}` : `Valid until ${day}`}
    >
      {isExpired ? <CalendarX className="h-3.5 w-3.5" /> : <CalendarCheck className="h-3.5 w-3.5" />}
      {isExpired ? `Expired — 3 months over (${day})` : `Valid until ${day}`}
    </span>
  );
}

/** Clinic time zone from the server config (CLINIC_TIMEZONE), injected by the page shell. */
export const clinicTimeZone = document.querySelector<HTMLMetaElement>('meta[name="clinic-timezone"]')?.content || "Asia/Dhaka";

/** The expiry instant is the end of a clinic day; show that calendar day. */
export function fmtClinicDay(iso: string) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: clinicTimeZone }).format(new Date(iso));
  return fmtDay(day);
}
