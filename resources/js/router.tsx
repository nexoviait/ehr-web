import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router-dom";
import { BarChart3, CalendarDays, ClipboardList, FilePlus2, FileText, ScanLine, ShoppingCart, Truck, LayoutGrid, Package, ScrollText, Settings, ShieldCheck, Stethoscope, User, Users } from "lucide-react";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { Spinner, type NavGroup, type NavItem } from "@/components/app-ui";
import { FullScreenLoader, PortalLayout } from "@/components/portal-layout";
import AuthPage from "@/pages/auth/AuthPage";
import ForgotPassword from "@/pages/auth/ForgotPassword";
import ResetPassword from "@/pages/auth/ResetPassword";
import NotFound from "@/pages/NotFound";
import { SiteHead } from "@/components/site";
import { RouteError } from "@/components/route-error";
import { importWithReload } from "@/lib/chunk-reload";
import { PatientScope } from "@/lib/acting-patient";

const page = (load: () => Promise<{ default: React.ComponentType }>) => {
  const Component = lazy(importWithReload(load));
  return (
    <Suspense fallback={<Spinner />}>
      <Component />
    </Suspense>
  );
};

const nav: Record<"patient" | "doctor" | "pharmacy" | "lab" | "admin", NavItem[]> = {
  patient: [
    { to: "/patient", label: "Dashboard", icon: LayoutGrid, exact: true },
    { to: "/patient/records", label: "Records", icon: FileText },
    { to: "/patient/appointments", label: "Appointments", icon: CalendarDays },
    { to: "/patient/profile", label: "Profile", icon: User },
  ],
  doctor: [
    { to: "/doctor", label: "Dashboard", icon: LayoutGrid, exact: true },
    { to: "/doctor/patients", label: "Patients", icon: Users },
    { to: "/doctor/prescribe", label: "New Rx", icon: FilePlus2 },
    { to: "/doctor/profile", label: "Profile", icon: User },
  ],
  pharmacy: [
    { to: "/pharmacy", label: "Dashboard", icon: LayoutGrid, exact: true },
    { to: "/pharmacy/dispense", label: "Dispense", icon: ScanLine },
    { to: "/pharmacy/pos", label: "New sale", icon: ShoppingCart },
    { to: "/pharmacy/medicines", label: "Medicines", icon: Package },
    { to: "/pharmacy/purchases", label: "Purchases", icon: Truck },
    { to: "/pharmacy/sales", label: "Sales", icon: ClipboardList },
    { to: "/pharmacy/reports", label: "Reports", icon: BarChart3 },
    { to: "/pharmacy/profile", label: "Profile", icon: User },
  ],
  lab: [
    { to: "/lab", label: "Dashboard", icon: LayoutGrid, exact: true },
    { to: "/lab/new", label: "New report", icon: FilePlus2 },
    { to: "/lab/profile", label: "Profile", icon: User },
  ],
  admin: [
    { to: "/admin", label: "Dashboard", icon: LayoutGrid, exact: true },
    { to: "/admin/doctors", label: "Doctors", icon: Stethoscope },
    { to: "/admin/staff", label: "Staff Access", icon: ShieldCheck },
    { to: "/admin/users", label: "Users", icon: Users },
    { to: "/admin/audit", label: "Audit Log", icon: ScrollText },
    { to: "/admin/settings", label: "Settings", icon: Settings },
  ],
};

/** An administrator's sidebar: every portal's pages in one place (each portal's own Profile is left out). */
const withoutProfile = (items: NavItem[]) => items.filter((n) => !n.to.endsWith("/profile"));
const adminGroups: NavGroup[] = [
  { label: "Administration", items: nav.admin },
  { label: "Doctor", items: withoutProfile(nav.doctor) },
  { label: "Pharmacy", items: withoutProfile(nav.pharmacy) },
  { label: "Laboratory", items: withoutProfile(nav.lab) },
  { label: "Patient", items: withoutProfile(nav.patient) },
];

function Root({ children }: { children?: ReactNode }) {
  return <AuthProvider><SiteHead />{children ?? <Outlet />}</AuthProvider>;
}

/** "/" sends signed-in users to their portal and everyone else to the login page. */
function Home() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  return <Navigate to={user ? user.home : "/login"} replace />;
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/login", element: <AuthPage initialMode="signin" /> },
      { path: "/register", element: <AuthPage initialMode="signup" /> },
      { path: "/forgot-password", element: <ForgotPassword /> },
      { path: "/reset-password", element: <ResetPassword /> },
      // Public pages (app-store listing links): no sign-in needed.
      { path: "/terms", element: page(() => import("@/pages/public/Terms")) },
      { path: "/privacy-policy", element: page(() => import("@/pages/public/PrivacyPolicy")) },
      { path: "/delete-account", element: page(() => import("@/pages/public/DeleteAccount")) },
      {
        path: "/patient",
        element: <PortalLayout role="patient" adminNav={adminGroups} nav={nav.patient} />,
        children: [
          { path: "notifications", element: page(() => import("@/pages/shared/Notifications")) },
          {
            // An administrator chooses the patient they are acting for first.
            element: <PatientScope />,
            children: [
              { index: true, element: page(() => import("@/pages/patient/Dashboard")) },
              { path: "records", element: page(() => import("@/pages/patient/Records")) },
              { path: "appointments", element: page(() => import("@/pages/patient/Appointments")) },
            ],
          },
          { path: "profile", element: page(() => import("@/pages/shared/Profile")) },
        ],
      },
      {
        path: "/doctor",
        element: <PortalLayout role="doctor" adminNav={adminGroups} nav={nav.doctor} />,
        children: [
          { path: "notifications", element: page(() => import("@/pages/shared/Notifications")) },
          { index: true, element: page(() => import("@/pages/doctor/Dashboard")) },
          { path: "patients", element: page(() => import("@/pages/doctor/Patients")) },
          { path: "prescribe", element: page(() => import("@/pages/doctor/Prescribe")) },
          { path: "profile", element: page(() => import("@/pages/shared/Profile")) },
        ],
      },
      {
        path: "/pharmacy",
        element: <PortalLayout role="pharmacy" adminNav={adminGroups} nav={nav.pharmacy} />,
        children: [
          { path: "notifications", element: page(() => import("@/pages/shared/Notifications")) },
          { index: true, element: page(() => import("@/pages/pharmacy/Dashboard")) },
          { path: "dispense", element: page(() => import("@/pages/pharmacy/Dispense")) },
          { path: "pos", element: page(() => import("@/pages/pharmacy/Pos")) },
          { path: "medicines", element: page(() => import("@/pages/pharmacy/Medicines")) },
          { path: "purchases", element: page(() => import("@/pages/pharmacy/Purchases")) },
          { path: "sales", element: page(() => import("@/pages/pharmacy/Sales")) },
          { path: "reports", element: page(() => import("@/pages/pharmacy/Reports")) },
          // Old addresses keep working.
          { path: "prescriptions", element: <Navigate to="/pharmacy/dispense" replace /> },
          { path: "inventory", element: <Navigate to="/pharmacy/medicines" replace /> },
          { path: "profile", element: page(() => import("@/pages/shared/Profile")) },
        ],
      },
      {
        path: "/lab",
        element: <PortalLayout role="lab" adminNav={adminGroups} nav={nav.lab} />,
        children: [
          { path: "notifications", element: page(() => import("@/pages/shared/Notifications")) },
          { index: true, element: page(() => import("@/pages/lab/Dashboard")) },
          { path: "new", element: page(() => import("@/pages/lab/NewReport")) },
          { path: "profile", element: page(() => import("@/pages/shared/Profile")) },
        ],
      },
      {
        path: "/admin",
        element: <PortalLayout role="admin" adminNav={adminGroups} nav={nav.admin} />,
        children: [
          { path: "notifications", element: page(() => import("@/pages/shared/Notifications")) },
          { index: true, element: page(() => import("@/pages/admin/Dashboard")) },
          { path: "doctors", element: page(() => import("@/pages/admin/Doctors")) },
          { path: "staff", element: page(() => import("@/pages/admin/Staff")) },
          { path: "users", element: page(() => import("@/pages/admin/Users")) },
          { path: "audit", element: page(() => import("@/pages/admin/Audit")) },
          { path: "settings", element: page(() => import("@/pages/admin/Settings")) },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);
