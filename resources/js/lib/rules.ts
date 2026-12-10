import type { Role, StaffRole } from "@/types/api";

export const roles: readonly Role[] = ["patient", "doctor", "pharmacy", "lab", "admin"];

/** How each role is named to people, everywhere in the app. */
export const ROLE_LABEL: Record<Role, string> = { patient: "Patient", doctor: "Doctor", pharmacy: "Pharmacist", lab: "Lab technician", admin: "Admin" };

export const STAFF_ROLES: readonly StaffRole[] = ["doctor", "pharmacy", "lab"];

/** What an applicant should put in the credentials box for each staff role. */
export const CREDENTIAL_HINT: Record<StaffRole, string> = {
  doctor: "BMDC registration number and workplace",
  pharmacy: "Pharmacy Council registration number and pharmacy",
  lab: "Medical technology diploma or degree, and the lab you work at",
};

/** Portals an administrator may also open (the server lets admins stand in at these desks). */
const ADMIN_STANDS_IN: readonly Role[] = ["pharmacy", "lab"];

export function canEnter(assigned: readonly string[], requested: Role) {
  return assigned.includes(requested) || (assigned.includes("admin") && ADMIN_STANDS_IN.includes(requested));
}

/** Every portal this account can open, in a fixed order, for the portal switcher. */
export function portalsFor(assigned: readonly string[]): Role[] {
  return (["admin", "doctor", "pharmacy", "lab", "patient"] as const).filter((r) => canEnter(assigned, r));
}
