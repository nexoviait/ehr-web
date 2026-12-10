import { Navigate, Outlet, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { AppShell, Card, Logo, Spinner, type NavGroup, type NavItem } from "@/components/app-ui";
import { canEnter, portalsFor, ROLE_LABEL } from "@/lib/rules";
import type { Role } from "@/types/api";

/** Guards a portal by role and renders it inside the shared app shell. */
export function PortalLayout({ role, nav, adminNav }: { role: Role; nav: NavItem[]; /** An administrator's sidebar: every portal. */ adminNav?: NavGroup[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  if (!canEnter(user.roles, role)) {
    if (user.home !== `/${role}`) return <Navigate to={user.home} replace />;
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="max-w-md text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-primary" />
          <h1 className="mt-4 text-xl font-bold">Access not granted</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account does not have the {role} role. Staff access is approved by the administration team.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <AppShell
      nav={nav}
      groups={user.roles.includes("admin") ? adminNav : undefined}
      user={{ id: user.id, name: user.name || "Account", role: user.roles.includes(role) ? ROLE_LABEL[role] : `${ROLE_LABEL.admin} · ${ROLE_LABEL[role]}`, avatar: user.avatar_url }}
      portals={portalsFor(user.roles)}
      current={role}
    >
      <Outlet />
    </AppShell>
  );
}

export function FullScreenLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background">
      <Logo />
      <Spinner label="Loading your portal…" />
    </div>
  );
}
