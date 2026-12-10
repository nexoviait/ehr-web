import { useSyncExternalStore } from "react";
import { Outlet } from "react-router-dom";
import { UserRound } from "lucide-react";
import { useUser } from "@/auth/AuthProvider";
import { Card } from "@/components/app-ui";
import { PatientPicker } from "@/components/patient-picker";
import { actingPatientId, chooseActingPatient as choose, subscribeActingPatient } from "@/lib/acting-patient-store";

/**
 * Whose patient portal is open. A patient always sees their own; an administrator chooses the
 * patient they are helping.
 */
export function useActingPatient() {
  const user = useUser();
  const picked = useSyncExternalStore(subscribeActingPatient, actingPatientId);
  const onBehalf = user.roles.includes("admin");
  // An administrator who is also a patient starts on their own records.
  const id = onBehalf ? picked ?? (user.roles.includes("patient") ? user.id : null) : user.id;

  return {
    id,
    self: id === user.id,
    onBehalf,
    choose,
    /** Narrows appointment lists to this patient's visits. */
    scope: onBehalf ? { patient_id: id ?? "" } : { as: "patient" as const },
  };
}

/** The patient pages' frame: an administrator first picks the patient they are acting for. */
export function PatientScope() {
  const { id, onBehalf, choose: pick } = useActingPatient();
  if (!onBehalf) return <Outlet />;

  return (
    <>
      <Card className="mb-6 !p-4">
        <div className="mb-3 flex items-center gap-2">
          <UserRound className="h-4 w-4 text-primary" aria-hidden />
          <p className="text-sm font-semibold">Patient view</p>
          <p className="text-xs text-muted-foreground">· you are acting for this patient; everything you do is recorded under your name</p>
        </div>
        <PatientPicker value={id ?? ""} onChange={(v) => pick(v || null)} compact />
      </Card>
      {id ? <Outlet key={id} /> : (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Choose a patient above to see their dashboard, records and appointments.
        </p>
      )}
    </>
  );
}

/** Doctor-desk lists: a doctor sees their own side; an administrator (not a doctor) the whole clinic. */
export function useDoctorSide(): "doctor" | undefined {
  return useUser().roles.includes("doctor") ? "doctor" : undefined;
}
