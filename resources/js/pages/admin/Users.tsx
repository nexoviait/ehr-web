import { useDeferredValue, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Ban, Droplet, Eye, KeyRound, Loader2, Pencil, RotateCcw, Search, ShieldCheck, Stethoscope, UserCheck, UserPlus, Users as UsersIcon } from "lucide-react";
import { CreateUserDialog, EditDetailsDialog, EditRolesDialog } from "@/components/admin/user-dialogs";
import { useAuth } from "@/auth/AuthProvider";
import { useSendPasswordReset, useSetActive } from "@/hooks/admin-users";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { Dialog } from "@/components/dialog";
import { UserAvatar } from "@/components/user-avatar";
import { Pagination } from "@/components/pagination";
import { useAdminUsers, type UserSort } from "@/hooks/queries";
import { fmtDate, fmtDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Role, User } from "@/types/api";

type Tab = Role | "";

const TABS: { key: Tab; label: string }[] = [
  { key: "", label: "All users" },
  { key: "patient", label: "Patients" },
  { key: "doctor", label: "Doctors" },
  { key: "pharmacy", label: "Pharmacists" },
  { key: "lab", label: "Lab" },
  { key: "admin", label: "Admins" },
];

const ROLE_BADGE: Record<Role, { label: string; className: string }> = {
  admin: { label: "Admin", className: "bg-rose-50 text-rose-700 ring-rose-600/20" },
  doctor: { label: "Doctor", className: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  pharmacy: { label: "Pharmacist", className: "bg-violet-50 text-violet-700 ring-violet-600/20" },
  lab: { label: "Lab technician", className: "bg-amber-50 text-amber-800 ring-amber-600/20" },
  patient: { label: "Patient", className: "bg-slate-50 text-slate-700 ring-slate-500/20" },
};

/** Staff roles first, so a doctor who is also a patient reads "Doctor, Patient". */
const ROLE_ORDER: Role[] = ["admin", "doctor", "pharmacy", "lab", "patient"];

const SORTS: { value: UserSort; label: string }[] = [
  { value: "name", label: "Name A–Z" },
  { value: "-name", label: "Name Z–A" },
  { value: "-created_at", label: "Newest first" },
  { value: "created_at", label: "Oldest first" },
];

const controlCls = "h-10 rounded-lg border border-border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40";

function Avatar({ user, size = "md" }: { user: User; size?: "md" | "lg" }) {
  return <UserAvatar name={user.name} url={user.avatar_url} seed={user.id} size={size} />;
}

function RoleBadges({ roles }: { roles: Role[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {[...roles].sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b)).map((r) => (
        <span key={r} className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", ROLE_BADGE[r].className)}>{ROLE_BADGE[r].label}</span>
      ))}
    </div>
  );
}

export default function AdminUsers() {
  const [tab, setTab] = useState<Tab>("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<UserSort>("name");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [viewing, setViewing] = useState<User | null>(null);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState<"" | "active" | "disabled">("");
  const [blood, setBlood] = useState("");
  const term = useDeferredValue(search.trim());

  const list = useAdminUsers({ role: tab, search: term, sort, status, blood_group: blood, page, per_page: perPage });
  const counts: Record<string, number | undefined> = {
    "": useAdminUsers({ per_page: 1 }).data?.meta.total,
    patient: useAdminUsers({ role: "patient", per_page: 1 }).data?.meta.total,
    doctor: useAdminUsers({ role: "doctor", per_page: 1 }).data?.meta.total,
    pharmacy: useAdminUsers({ role: "pharmacy", per_page: 1 }).data?.meta.total,
    lab: useAdminUsers({ role: "lab", per_page: 1 }).data?.meta.total,
    admin: useAdminUsers({ role: "admin", per_page: 1 }).data?.meta.total,
  };
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;
  const first = meta && meta.total ? (meta.current_page - 1) * meta.per_page + 1 : 0;
  const last = meta ? Math.min(meta.current_page * meta.per_page, meta.total) : 0;
  const filtered = !!search || sort !== "name" || !!status || !!blood;

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Everyone with an account. Add staff, change roles and switch accounts off."
        action={<button onClick={() => setCreating(true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep"><UserPlus className="h-4 w-4" /> Add user</button>}
      />

      <Card className="overflow-hidden p-0">
        {/* Role tabs */}
        <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border px-4" role="tablist" aria-label="Filter by role">
          {TABS.map((t) => (
            <button
              key={t.key || "all"}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => { setTab(t.key); setPage(1); }}
              className={cn(
                "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition",
                tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {counts[t.key] !== undefined && (
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", tab === t.key ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground")}>{counts[t.key]}</span>
              )}
            </button>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search name, email or phone…"
              aria-label="Search users"
              className={cn(controlCls, "w-full pl-9")}
            />
          </div>
          <select value={blood} onChange={(e) => { setBlood(e.target.value); setPage(1); }} className={cn(controlCls, blood && "border-primary text-primary")} aria-label="Blood group">
            <option value="">Any blood group</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => <option key={g} value={g}>Blood {g}</option>)}
          </select>
          <select value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1); }} className={controlCls} aria-label="Status">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Deactivated</option>
          </select>
          <select value={sort} onChange={(e) => { setSort(e.target.value as UserSort); setPage(1); }} className={controlCls} aria-label="Sort">
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          {filtered && (
            <button onClick={() => { setSearch(""); setSort("name"); setStatus(""); setBlood(""); setPage(1); }} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          )}
        </div>

        {/* Table */}
        <div className="relative overflow-x-auto">
          {list.isFetching && !list.isLoading && <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary" />}
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3">User</th>
                <th scope="col" className="w-44 px-4 py-3">Phone</th>
                <th scope="col" className="w-48 px-4 py-3">Roles</th>
                <th scope="col" className="w-24 px-4 py-3">Blood</th>
                <th scope="col" className="w-36 px-4 py-3">Joined</th>
                <th scope="col" className="w-24 px-4 py-3 text-right"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.isLoading && <tr><td colSpan={6}><Spinner /></td></tr>}
              {list.isError && (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                  Could not load users. <button className="font-semibold text-primary" onClick={() => void list.refetch()}>Try again</button>
                </td></tr>
              )}
              {!list.isLoading && !list.isError && rows.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-14 text-center">
                  <UsersIcon className="mx-auto h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 font-medium">{search ? "No users match your search" : "No users in this group yet"}</p>
                </td></tr>
              )}
              {rows.map((u) => (
                <tr key={u.id} className={cn("cursor-pointer transition-colors hover:bg-muted/40", u.is_active === false && "bg-muted/30")} onClick={() => setViewing(u)}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar user={u} />
                      <div className="min-w-0">
                        <p className={cn("flex items-center gap-2 truncate font-medium", u.is_active === false && "text-muted-foreground")}>
                          {u.name}
                          {u.is_active === false && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground ring-1 ring-inset ring-border">Deactivated</span>}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">{u.profile?.phone || "—"}</td>
                  <td className="px-4 py-3"><RoleBadges roles={u.roles} /></td>
                  <td className="px-4 py-3">
                    {u.profile?.blood_group ? <span className="inline-flex items-center gap-1 font-medium"><Droplet className="h-3.5 w-3.5 text-primary" />{u.profile.blood_group}</span> : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{u.created_at ? fmtDay(u.created_at) : "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={(e) => { e.stopPropagation(); setViewing(u); }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted"
                      aria-label={`View ${u.name}`}
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row">
          <p className="text-muted-foreground">
            {meta && meta.total > 0 ? <>Showing <span className="font-medium text-foreground">{first}–{last}</span> of <span className="font-medium text-foreground">{meta.total}</span></> : "No results"}
          </p>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-muted-foreground">
              Rows
              <select value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }} className="h-8 rounded-md border border-border bg-card px-2 text-sm text-foreground">
                {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <Pagination meta={meta} onPage={setPage} />
          </div>
        </div>
      </Card>

      <Dialog open={!!viewing} onClose={() => setViewing(null)} variant="right" title="User details">
        {viewing && <UserDetails user={viewing} onChanged={setViewing} />}
      </Dialog>
      <CreateUserDialog open={creating} onClose={() => setCreating(false)} onCreated={setViewing} />
    </>
  );
}

function UserDetails({ user, onChanged }: { user: User; onChanged: (u: User) => void }) {
  const p = user.profile;
  const field = (label: string, value: ReactNode) => (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value || <span className="font-normal text-muted-foreground">—</span>}</dd>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Avatar user={user} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{user.name}</p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          <div className="mt-2"><RoleBadges roles={user.roles} /></div>
        </div>
      </div>

      <AccountActions user={user} onChanged={onChanged} />

      {(p?.allergies || p?.chronic_conditions) && (
        <div className="flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/20">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div className="space-y-1">
            {p?.allergies && <p><span className="font-semibold">Allergies:</span> {p.allergies}</p>}
            {p?.chronic_conditions && <p><span className="font-semibold">Chronic conditions:</span> {p.chronic_conditions}</p>}
          </div>
        </div>
      )}

      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Personal</h3>
        <dl className="divide-y divide-border">
          {field("Phone", p?.phone)}
          {field("Date of birth", p?.date_of_birth ? fmtDay(p.date_of_birth) : "")}
          {field("Gender", p?.gender)}
          {field("National ID", p?.nid_number)}
          {field("Address", p?.address)}
          {field("Occupation", p?.occupation)}
          {field("Marital status", p?.marital_status)}
        </dl>
      </section>

      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Medical</h3>
        <dl className="divide-y divide-border">
          {field("Blood group", p?.blood_group)}
          {field("Height", p?.height_cm != null ? `${p.height_cm} cm` : "")}
          {field("Weight", p?.weight_kg != null ? `${p.weight_kg} kg` : "")}
          {field("Current medicines", p?.current_medications)}
        </dl>
      </section>

      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Emergency contact</h3>
        <dl className="divide-y divide-border">
          {field("Name", p?.emergency_contact_name)}
          {field("Phone", p?.emergency_contact_phone)}
        </dl>
      </section>

      <p className="border-t border-border pt-4 text-xs text-muted-foreground">Account created {fmtDate(user.created_at)}</p>
    </div>
  );
}

/** What an administrator can do to this account. */
function AccountActions({ user, onChanged }: { user: User; onChanged: (u: User) => void }) {
  const { user: me } = useAuth();
  const [editing, setEditing] = useState<User | null>(null);
  const [roles, setRoles] = useState<User | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const reset = useSendPasswordReset();
  const setActive = useSetActive();
  const isMe = me?.id === user.id;
  const active = user.is_active !== false;
  const btn = "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium hover:bg-muted disabled:opacity-50";

  return (
    <section className="rounded-xl border border-border p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Account</h3>
        {active ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">Active</span>
          : <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground ring-1 ring-inset ring-border">Deactivated {user.disabled_at ? fmtDay(user.disabled_at) : ""}</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setEditing(user)} className={btn}><Pencil className="h-4 w-4" /> Edit details</button>
        <button onClick={() => setRoles(user)} className={btn}><ShieldCheck className="h-4 w-4" /> Change roles</button>
        <button onClick={() => reset.mutate(user.id)} disabled={reset.isPending || !active} className={btn}>
          {reset.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Send reset link
        </button>
        {active ? (
          <button onClick={() => setConfirmOff(true)} disabled={isMe} title={isMe ? "You cannot deactivate your own account" : undefined} className={cn(btn, "text-destructive hover:bg-destructive/5")}><Ban className="h-4 w-4" /> Deactivate</button>
        ) : (
          <button onClick={() => setActive.mutate({ id: user.id, active: true }, { onSuccess: onChanged })} disabled={setActive.isPending} className={cn(btn, "text-emerald-700")}><UserCheck className="h-4 w-4" /> Reactivate</button>
        )}
      </div>
      {user.roles.includes("doctor") && (
        <Link to="/admin/doctors" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><Stethoscope className="h-4 w-4" /> Doctor profile and schedule</Link>
      )}

      <EditDetailsDialog user={editing} onClose={() => setEditing(null)} onSaved={onChanged} />
      <EditRolesDialog user={roles} onClose={() => setRoles(null)} onSaved={onChanged} />
      <Dialog open={confirmOff} onClose={() => setConfirmOff(false)} title={`Deactivate ${user.name}?`}
        description="They are signed out everywhere and can't sign in. Their records stay; you can reactivate them at any time."
        footer={<>
          <button type="button" onClick={() => setConfirmOff(false)} className="h-10 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">Cancel</button>
          <button type="button" disabled={setActive.isPending} onClick={() => setActive.mutate({ id: user.id, active: false }, { onSuccess: (u) => { onChanged(u); setConfirmOff(false); } })}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-destructive px-5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60">
            {setActive.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Deactivate
          </button>
        </>}
      />
    </section>
  );
}
