/**
 * The patient an administrator is acting for in the patient portal, kept for this browser tab so
 * moving between pages keeps the choice. (No React here, so sign-out can clear it without imports.)
 */
const KEY = "ehr.acting-patient";
const listeners = new Set<() => void>();
let chosen: string | null = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(KEY);

export function chooseActingPatient(id: string | null) {
  chosen = id;
  if (id) sessionStorage.setItem(KEY, id);
  else sessionStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

/** Forget the chosen patient (on sign-out, so the next person starts clean). */
export const forgetActingPatient = () => chooseActingPatient(null);

export const actingPatientId = () => chosen;

export function subscribeActingPatient(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
