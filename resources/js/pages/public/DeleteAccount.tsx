import { Link, useNavigate } from "react-router-dom";
import { LogIn, Trash2 } from "lucide-react";
import { PrimaryButton } from "@/components/app-ui";
import { PublicLayout, Section } from "@/components/public-page";
import { useAuth } from "@/auth/AuthProvider";
import { useSite } from "@/hooks/site";

/** Where the delete form lives, inside the patient portal. */
const PROFILE_SECURITY = "/patient/profile?tab=security";

/**
 * The public account-deletion page (the URL app stores ask for). It explains what is deleted and
 * kept; the delete button itself is only in Profile → Security, after signing in.
 */
export default function DeleteAccount() {
  const site = useSite().data;
  const name = site?.site_name ?? "EHR-BD";
  const { user } = useAuth();
  const navigate = useNavigate();
  const isPatient = user?.roles.every((r) => r === "patient") ?? false;

  return (
    <PublicLayout title="Delete your account" subtitle={`How to permanently delete your ${name} account and personal information.`}>
      <Section title="How to delete">
        <ol className="ml-5 list-decimal space-y-1.5">
          <li>Sign in to the {name} app or this website.</li>
          <li>Go to <strong>Profile → Security</strong>.</li>
          <li>Under <strong>Delete account</strong>, enter your password, tick the confirmation box and press <strong>Delete my account</strong>.</li>
        </ol>
      </Section>

      <Section title="What is deleted">
        <ul>
          <li>Your name, email address and password</li>
          <li>Your profile: phone, date of birth, address, NID, emergency contact and health details you entered</li>
          <li>Your profile photo and notifications</li>
          <li>Every sign-in on every device. Upcoming appointments are cancelled.</li>
        </ul>
        <p>This happens straight away and cannot be undone. You can register again later with the same email.</p>
      </Section>

      <Section title="What is kept">
        <p>
          Medical records, prescriptions, lab reports, vaccinations and past appointments are part of the clinical record
          healthcare providers must keep by law. They are kept, no longer linked to your name or email, for as long as the
          law requires. See the <Link to="/privacy-policy" className="font-medium text-primary">Privacy Policy</Link>.
        </p>
      </Section>

      <div className="rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8">
        {!user ? (
          <>
            <p className="text-sm text-muted-foreground">Sign in first. You will be taken straight to the delete option in your profile.</p>
            <PrimaryButton type="button" className="mt-4 w-full sm:w-auto" onClick={() => navigate("/login", { state: { from: PROFILE_SECURITY } })}>
              <LogIn className="h-5 w-5" /> Sign in to continue
            </PrimaryButton>
          </>
        ) : isPatient ? (
          <>
            <p className="text-sm text-muted-foreground">Signed in as <strong className="text-foreground">{user.email}</strong>.</p>
            <PrimaryButton type="button" className="mt-4 w-full sm:w-auto" onClick={() => navigate(PROFILE_SECURITY)}>
              <Trash2 className="h-5 w-5" /> Go to Profile → Security
            </PrimaryButton>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Staff accounts (doctor, pharmacy, lab, administrator) are closed by an administrator.
            {site?.email && <> Email <a className="text-primary" href={`mailto:${site.email}`}>{site.email}</a>.</>}
          </p>
        )}
      </div>
    </PublicLayout>
  );
}
