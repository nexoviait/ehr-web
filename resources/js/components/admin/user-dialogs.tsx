import { useState, type FormEvent, type ReactNode } from "react";
import { Check, Copy, Eye, EyeOff, FlaskConical, HeartPulse, Loader2, Mail, KeyRound, Pill, ShieldCheck, Sparkles, Stethoscope, type LucideIcon } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { useCreateUser, useSetRoles, useUpdateUser, type NewUser } from "@/hooks/admin-users";
import { useDepartments } from "@/hooks/queries";
import { parseFormError, type FieldErrors } from "@/lib/form-errors";
import { cn } from "@/lib/utils";
import type { Role, User } from "@/types/api";

const fieldCls = "h-11 w-full rounded-xl border border-border bg-card px-3.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 aria-[invalid=true]:border-destructive";

/** What each role can do, so the admin knows what they are granting. */
export const ROLE_INFO: Record<Role, { label: string; icon: LucideIcon; text: string }> = {
  doctor: { label: "Doctor", icon: Stethoscope, text: "Sees their patients' records, confirms visits, writes prescriptions." },
  pharmacy: { label: "Pharmacist", icon: Pill, text: "Dispenses prescriptions, sells, manages stock and purchases." },
  lab: { label: "Lab technician", icon: FlaskConical, text: "Finds patients and enters test results and reports." },
  patient: { label: "Patient", icon: HeartPulse, text: "Books visits and sees their own records and prescriptions." },
  admin: { label: "Administrator", icon: ShieldCheck, text: "Manages accounts, settings and every portal. Grant with care." },
};
const ROLE_ORDER: Role[] = ["doctor", "pharmacy", "lab", "patient", "admin"];

export function RoleChooser({ value, onChange, error }: { value: Role[]; onChange: (r: Role[]) => void; error?: string }) {
  const toggle = (r: Role) => onChange(value.includes(r) ? value.filter((x) => x !== r) : [...value, r]);
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Roles <span className="font-normal text-muted-foreground">(one or more)</span></legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ROLE_ORDER.map((r) => {
          const { label, icon: Icon, text } = ROLE_INFO[r];
          const on = value.includes(r);
          return (
            <label key={r} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors", on ? (r === "admin" ? "border-rose-400 bg-rose-50/60" : "border-primary bg-primary-soft/50") : "border-border hover:bg-muted/50")}>
              <input type="checkbox" checked={on} onChange={() => toggle(r)} className="sr-only" />
              <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}><Icon className="h-4 w-4" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2 text-sm font-semibold">{label}{on && <Check className="h-4 w-4 text-primary" aria-hidden />}</span>
                <span className="block text-xs text-muted-foreground">{text}</span>
              </span>
            </label>
          );
        })}
      </div>
      {error && <p className="mt-1.5 text-xs text-destructive" role="alert">{error}</p>}
    </fieldset>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {(error || hint) && <span className={cn("mt-1 block text-xs", error ? "text-destructive" : "text-muted-foreground")}>{error ?? hint}</span>}
    </label>
  );
}

/** A 14-character password with upper, lower, digits and a symbol, from the browser's secure RNG. */
function strongPassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!@#$%*?"];
  const pick = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  const chars = [...sets.map(pick), ...Array.from({ length: 10 }, () => pick(sets.join("")))];
  return chars.sort(() => crypto.getRandomValues(new Int8Array(1))[0]).join("");
}

/** Admin creates an account for a member of staff (or a patient at the front desk). */
export function CreateUserDialog({ open, onClose, defaultRoles = [], onCreated }: { open: boolean; onClose: () => void; defaultRoles?: Role[]; onCreated?: (u: User) => void }) {
  const create = useCreateUser();
  const departments = useDepartments();
  const [v, setV] = useState({ name: "", email: "", phone: "", department_id: "", specialization: "", bmdc_number: "", password: "" });
  const [roles, setRoles] = useState<Role[]>(defaultRoles);
  const [method, setMethod] = useState<"invite" | "password">("invite");
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => { setV((x) => ({ ...x, [k]: e.target.value })); setErrors(({ [k]: _, ...rest }) => rest); };

  function close() {
    setV({ name: "", email: "", phone: "", department_id: "", specialization: "", bmdc_number: "", password: "" });
    setRoles(defaultRoles); setMethod("invite"); setErrors({}); setShow(false);
    onClose();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const local: FieldErrors = {};
    if (!v.name.trim()) local.name = "Enter the person's full name.";
    if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) local.email = "Enter a valid email address.";
    if (!roles.length) local.roles = "Choose at least one role.";
    if (method === "password" && v.password.length < 8) local.password = "Use at least 8 characters.";
    if (Object.keys(local).length) { setErrors(local); return; }

    const body: NewUser = {
      name: v.name.trim(), email: v.email.trim(), phone: v.phone.trim(), roles,
      password: method === "password" ? v.password : null,
      ...(roles.includes("doctor") ? { doctor: { department_id: v.department_id, specialization: v.specialization.trim(), bmdc_number: v.bmdc_number.trim() } } : {}),
    };
    create.mutate(body, {
      onSuccess: (u) => { close(); onCreated?.(u); },
      onError: (err) => {
        const f = parseFormError(err);
        const fields = { ...f.fields };
        for (const [k, msg] of Object.entries(f.fields)) if (k.startsWith("roles.")) fields.roles = msg;
        for (const k of ["department_id", "specialization", "bmdc_number"]) if (f.fields[`doctor.${k}`]) fields[k] = f.fields[`doctor.${k}`];
        setErrors(Object.keys(fields).length ? fields : { form: f.message ?? "Could not create the account." });
      },
    });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Add a user"
      description="Create an account for a doctor, pharmacist, lab technician, administrator or patient."
      className="max-w-2xl"
      footer={
        <>
          <button type="button" onClick={close} className="h-10 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">Cancel</button>
          <button type="submit" form="create-user" disabled={create.isPending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60">
            {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Create account
          </button>
        </>
      }
    >
      <form id="create-user" onSubmit={submit} noValidate className="space-y-5">
        {errors.form && <p className="rounded-xl bg-destructive/5 px-4 py-3 text-sm text-destructive ring-1 ring-inset ring-destructive/20" role="alert">{errors.form}</p>}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name" error={errors.name}><input value={v.name} onChange={set("name")} maxLength={255} autoComplete="off" aria-invalid={!!errors.name || undefined} className={fieldCls} placeholder="e.g. Dr. Farhana Islam" /></Field>
          <Field label="Email" error={errors.email} hint="They sign in with this address."><input type="email" value={v.email} onChange={set("email")} maxLength={255} autoComplete="off" aria-invalid={!!errors.email || undefined} className={fieldCls} placeholder="name@hospital.com" /></Field>
          <Field label="Phone" error={errors.phone} hint="Optional."><input type="tel" value={v.phone} onChange={set("phone")} maxLength={40} aria-invalid={!!errors.phone || undefined} className={fieldCls} placeholder="+8801XXXXXXXXX" /></Field>
        </div>

        <RoleChooser value={roles} onChange={(r) => { setRoles(r); setErrors(({ roles: _, ...rest }) => rest); }} error={errors.roles} />

        {roles.includes("doctor") && (
          <div className="rounded-xl border border-border bg-muted/30 p-4">
            <p className="mb-3 text-sm font-semibold">Doctor details <span className="font-normal text-muted-foreground">(optional, can be completed later under Doctors)</span></p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Department" error={errors.department_id}>
                <select value={v.department_id} onChange={set("department_id")} className={fieldCls}>
                  <option value="">Choose…</option>
                  {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </Field>
              <Field label="Specialization" error={errors.specialization}><input value={v.specialization} onChange={set("specialization")} maxLength={200} className={fieldCls} placeholder="e.g. Cardiology" /></Field>
              <Field label="BMDC number" error={errors.bmdc_number}><input value={v.bmdc_number} onChange={set("bmdc_number")} maxLength={50} className={fieldCls} placeholder="A-12345" /></Field>
            </div>
          </div>
        )}

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">How will they sign in?</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {([
              ["invite", Mail, "Email a set-up link", "They choose their own password. Recommended."],
              ["password", KeyRound, "Set a password now", "Give it to them in person. They can change it later."],
            ] as const).map(([key, Icon, title, text]) => (
              <label key={key} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3", method === key ? "border-primary bg-primary-soft/50" : "border-border hover:bg-muted/50")}>
                <input type="radio" name="method" checked={method === key} onChange={() => setMethod(key)} className="sr-only" />
                <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", method === key ? "text-primary" : "text-muted-foreground")} aria-hidden />
                <span><span className="block text-sm font-semibold">{title}</span><span className="block text-xs text-muted-foreground">{text}</span></span>
              </label>
            ))}
          </div>
          {method === "password" && (
            <div className="mt-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input type={show ? "text" : "password"} value={v.password} onChange={set("password")} autoComplete="new-password" aria-label="Password" aria-invalid={!!errors.password || undefined} className={cn(fieldCls, "pr-10 font-mono")} placeholder="At least 8 characters" />
                  <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                </div>
                <button type="button" onClick={() => { setV((x) => ({ ...x, password: strongPassword() })); setShow(true); setErrors(({ password: _, ...rest }) => rest); }} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-medium hover:bg-muted"><Sparkles className="h-4 w-4" /> Generate</button>
                {v.password && (
                  <button type="button" onClick={() => { void navigator.clipboard?.writeText(v.password); setCopied(true); setTimeout(() => setCopied(false), 1500); }} aria-label="Copy password" className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border hover:bg-muted">
                    {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>
                )}
              </div>
              {errors.password && <p className="mt-1 text-xs text-destructive">{errors.password}</p>}
            </div>
          )}
        </fieldset>
      </form>
    </Dialog>
  );
}

/** Edit name, email and phone. */
export function EditDetailsDialog({ user, onClose, onSaved }: { user: User | null; onClose: () => void; onSaved: (u: User) => void }) {
  const update = useUpdateUser();
  const [v, setV] = useState({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (user && loadedFor !== user.id) {
    setLoadedFor(user.id);
    setV({ name: user.name, email: user.email, phone: user.profile?.phone ?? "" });
    setErrors({});
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    update.mutate({ id: user.id, name: v.name.trim(), email: v.email.trim(), phone: v.phone.trim() }, {
      onSuccess: (u) => { onSaved(u); setLoadedFor(null); onClose(); },
      onError: (err) => setErrors(parseFormError(err).fields),
    });
  }

  return (
    <Dialog open={!!user} onClose={() => { setLoadedFor(null); onClose(); }} title="Edit details" description={user?.name}
      footer={<>
        <button type="button" onClick={() => { setLoadedFor(null); onClose(); }} className="h-10 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">Cancel</button>
        <button type="submit" form="edit-user" disabled={update.isPending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60">{update.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save</button>
      </>}>
      <form id="edit-user" onSubmit={submit} noValidate className="space-y-4">
        <Field label="Full name" error={errors.name}><input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={255} className={fieldCls} /></Field>
        <Field label="Email" error={errors.email} hint="Changing it changes the address they sign in with."><input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} maxLength={255} className={fieldCls} /></Field>
        <Field label="Phone" error={errors.phone}><input type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} maxLength={40} className={fieldCls} /></Field>
      </form>
    </Dialog>
  );
}

/** Change which portals an account can open. */
export function EditRolesDialog({ user, onClose, onSaved }: { user: User | null; onClose: () => void; onSaved: (u: User) => void }) {
  const setRolesMutation = useSetRoles();
  const [roles, setRoles] = useState<Role[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (user && loadedFor !== user.id) { setLoadedFor(user.id); setRoles(user.roles); }
  const close = () => { setLoadedFor(null); onClose(); };

  return (
    <Dialog open={!!user} onClose={close} title="Change roles" description={user ? `${user.name} · takes effect on their next page load` : undefined} className="max-w-2xl"
      footer={<>
        <button type="button" onClick={close} className="h-10 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">Cancel</button>
        <button type="button" disabled={!roles.length || setRolesMutation.isPending} onClick={() => user && setRolesMutation.mutate({ id: user.id, roles }, { onSuccess: (u) => { onSaved(u); close(); } })}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60">
          {setRolesMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save roles
        </button>
      </>}>
      <RoleChooser value={roles} onChange={setRoles} error={roles.length ? undefined : "Choose at least one role."} />
    </Dialog>
  );
}
