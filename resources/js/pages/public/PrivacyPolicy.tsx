import { Link } from "react-router-dom";
import { ContactDetails, Contents, POLICY_DATE, PublicLayout, Section, Summary } from "@/components/public-page";
import { useSite } from "@/hooks/site";

const S = {
  about: "1. About this policy",
  collect: "2. Information we collect",
  use: "3. How we use your information",
  basis: "4. Legal basis for processing",
  share: "5. How we share your information",
  cookies: "6. Cookies and similar technologies",
  permissions: "7. App permissions",
  security: "8. How we protect your information",
  retention: "9. How long we keep your information",
  deletion: "10. Deleting your account",
  rights: "11. Your rights and choices",
  children: "12. Children's privacy",
  storage: "13. Where your information is stored",
  changes: "14. Changes to this policy",
  contact: "15. Contact us",
};

export default function PrivacyPolicy() {
  const site = useSite().data;
  const name = site?.site_name ?? "EHR-BD";
  const org = site?.clinic_name ?? name;
  const deletePage = <Link to="/delete-account" className="font-medium text-primary">account deletion page</Link>;

  return (
    <PublicLayout title="Privacy Policy" subtitle={`Last updated: ${POLICY_DATE}`}>
      <Summary>
        <p><strong>In short:</strong></p>
        <ul>
          <li>We collect what is needed to provide and record your healthcare, and nothing for advertising.</li>
          <li>Your records are seen only by you and the staff involved in your care. Every access is logged.</li>
          <li>We never sell your information or share it with advertisers.</li>
          <li>You can delete your account at any time. Clinical records are kept only where the law requires it.</li>
        </ul>
      </Summary>

      <Contents items={Object.values(S)} />

      <Section title={S.about}>
        <p>
          This Privacy Policy explains how {org} ("<strong>we</strong>", "<strong>us</strong>", "<strong>our</strong>")
          collects, uses, shares and protects personal information when you use {name}, our electronic health record
          service, through our website or mobile app (together, the "<strong>Service</strong>").
        </p>
        <p>
          It applies to patients and to staff (doctors, pharmacy and laboratory staff and administrators) who use the
          Service. By using the Service you acknowledge that you have read this policy. It should be read together with
          our <Link to="/terms" className="font-medium text-primary">Terms &amp; Conditions</Link>.
        </p>
      </Section>

      <Section title={S.collect}>
        <h3>2.1 Information you give us</h3>
        <ul>
          <li><strong>Account information:</strong> your name, email address and password. Passwords are stored only as a secure one-way hash and can never be read, even by us.</li>
          <li><strong>Profile information</strong> (optional): phone number, date of birth, gender, blood group, address, national ID (NID) number, emergency contact, height, weight, occupation, marital status, allergies, long-term conditions and current medicines.</li>
          <li><strong>Profile photo</strong> (optional). Location and other hidden data (EXIF) are removed from the photo when it is uploaded.</li>
          <li><strong>Requests you make:</strong> appointment requests and reasons, prescription renewal requests and notes.</li>
          <li><strong>Staff applications:</strong> professional details and credentials (for example a BMDC registration number) when applying for a staff role.</li>
        </ul>

        <h3>2.2 Information created during your care</h3>
        <ul>
          <li>Appointments and their status.</li>
          <li>Medical records and clinical notes written by your doctors.</li>
          <li>Prescriptions, their codes and dispensing records, including pharmacy bills.</li>
          <li>Laboratory test results and report files.</li>
          <li>Vaccination history.</li>
        </ul>
        <p>This is health information, a special category of personal data, and we handle it with extra care.</p>

        <h3>2.3 Information collected automatically</h3>
        <ul>
          <li><strong>Access log:</strong> who signed in, and who viewed, created or changed a medical record, and when.</li>
          <li><strong>Sign-in data:</strong> the device name your app sends when signing in, and the session or token that keeps you signed in.</li>
          <li><strong>Technical data:</strong> like any website, our servers receive your IP address and browser or app details to deliver the Service and protect it from abuse.</li>
        </ul>

        <h3>2.4 Information we do not collect</h3>
        <p>
          We do not collect your precise location, contacts, call logs, messages, or photos and files other than the ones
          you choose to upload. We do not use advertising identifiers, analytics trackers or advertising SDKs.
        </p>
      </Section>

      <Section title={S.use}>
        <p>We use personal information only to:</p>
        <ul>
          <li><strong>Provide healthcare:</strong> book and manage appointments, keep your medical record, issue, renew and dispense prescriptions, and deliver lab results.</li>
          <li><strong>Run your account:</strong> sign you in, reset your password, and send in-app notifications (for example a confirmed appointment, a new prescription, a ready lab report or a vaccine that is due).</li>
          <li><strong>Keep the Service secure:</strong> prevent unauthorised access, detect misuse and keep an audit trail of who accessed records.</li>
          <li><strong>Meet legal duties:</strong> keep medical and pharmacy records as required by law and respond to lawful requests.</li>
          <li><strong>Improve the Service:</strong> fix errors and improve how it works, using the minimum information needed.</li>
        </ul>
        <p>We do not use your information for advertising, profiling or automated decisions about your care.</p>
      </Section>

      <Section title={S.basis}>
        <p>We process your information on one or more of these grounds:</p>
        <ul>
          <li><strong>Providing healthcare and the Service you asked for</strong>, including your account and records.</li>
          <li><strong>Your consent</strong>, for optional information such as your profile photo. You may withdraw it at any time by removing that information.</li>
          <li><strong>Legal obligations</strong>, such as keeping medical and pharmacy records.</li>
          <li><strong>Legitimate interests</strong> in keeping the Service secure and working, balanced against your rights.</li>
        </ul>
      </Section>

      <Section title={S.share}>
        <h3>5.1 Inside {org}</h3>
        <ul>
          <li><strong>Doctors</strong> see your records only after you book with them or they are assigned to your care.</li>
          <li><strong>Pharmacy staff</strong> see a prescription only when you give them its code to dispense it.</li>
          <li><strong>Laboratory staff</strong> see what they need to enter and issue your test reports.</li>
          <li><strong>Administrators</strong> manage accounts and may see records when needed to support you or run the Service.</li>
        </ul>

        <h3>5.2 Outside {org}</h3>
        <p>We share personal information outside {org} only:</p>
        <ul>
          <li>with <strong>service providers</strong> who work for us, such as hosting and email delivery (used for password resets), under contracts that let them use the information only to provide that service;</li>
          <li>when <strong>required by law</strong>, a court order or a government authority, or to protect someone's life or safety;</li>
          <li>with <strong>your permission</strong>, for example when you ask us to send records to another provider.</li>
        </ul>
        <p><strong>We do not sell, rent or trade your personal information</strong>, and we do not share it with advertisers or data brokers.</p>
      </Section>

      <Section title={S.cookies}>
        <p>
          The website uses only <strong>essential cookies</strong>: a session cookie that keeps you signed in and a
          security cookie that protects forms against cross-site request forgery. They are needed for the Service to
          work and cannot be switched off in the Service. We do not use advertising or tracking cookies.
        </p>
        <p>
          The website loads its typefaces from a font delivery service (Bunny Fonts), which receives your IP address in
          order to send the fonts. The mobile app keeps your sign-in token in the device's secure storage.
        </p>
      </Section>

      <Section title={S.permissions}>
        <p>The mobile app asks only for permissions it needs, and only when you use the related feature:</p>
        <ul>
          <li><strong>Internet:</strong> to connect to the Service.</li>
          <li><strong>Camera or photos</strong> (optional): to take or choose a profile photo.</li>
          <li><strong>Notifications</strong> (optional): to alert you about appointments, prescriptions, lab reports and vaccines.</li>
          <li><strong>Storage or downloads</strong> (optional): to save a lab report or receipt you choose to download.</li>
        </ul>
        <p>You can withdraw any permission in your device settings. The related feature will then stop working.</p>
      </Section>

      <Section title={S.security}>
        <ul>
          <li>All data is sent over encrypted connections (HTTPS/TLS).</li>
          <li>Passwords are hashed and never stored in readable form. New passwords must meet minimum strength rules.</li>
          <li>Access is limited by role, and every view or change of a medical record is logged.</li>
          <li>App sign-in tokens expire after 30 days. Changing your password signs you out of every other device.</li>
          <li>Administrators can disable an account immediately, which ends all its sessions.</li>
        </ul>
        <p>
          No system is completely secure. If a breach affects your information we will act quickly to contain it and
          tell you and the authorities where the law requires. Keep your password private and tell us at once if you
          think your account has been misused.
        </p>
      </Section>

      <Section title={S.retention}>
        <ul>
          <li><strong>Account and profile information:</strong> while your account is open. Erased when you delete your account.</li>
          <li><strong>Medical records, prescriptions, lab reports, vaccinations and past appointments:</strong> for as long as the law requires healthcare providers to keep them, then deleted or anonymised.</li>
          <li><strong>Pharmacy sales and stock records:</strong> as long as required for accounting and regulatory purposes.</li>
          <li><strong>Access logs:</strong> as long as needed for security and to answer questions about who accessed a record.</li>
        </ul>
      </Section>

      <Section title={S.deletion}>
        <p>
          You can delete your account at any time after signing in, under <strong>Profile → Security → Delete
          account</strong>, in the app or on the website. See the {deletePage} for step-by-step instructions.
        </p>
        <h3>What is deleted immediately</h3>
        <ul>
          <li>Your name, email address and password.</li>
          <li>Your profile information and profile photo.</li>
          <li>Your notifications and pending prescription renewal requests.</li>
          <li>Every sign-in on every device. Upcoming appointments are cancelled.</li>
        </ul>
        <h3>What is kept</h3>
        <p>
          Medical records, prescriptions, lab reports, vaccinations and past appointments are part of the clinical record
          that healthcare providers must keep by law. They are kept, no longer linked to your name or email address, for
          the period the law requires and then deleted. Deletion cannot be undone; you may register again later with the
          same email address as a new account.
        </p>
        <p>Staff accounts are closed by an administrator. Contact us using the details below.</p>
      </Section>

      <Section title={S.rights}>
        <p>Subject to applicable law, you have the right to:</p>
        <ul>
          <li><strong>Access</strong> your information. Most of it is visible in the app at any time.</li>
          <li><strong>Correct</strong> inaccurate information. Update your profile yourself, or ask us to correct a medical record.</li>
          <li><strong>Delete</strong> your account, as described in section 10.</li>
          <li><strong>Withdraw consent</strong> for optional information, for example by removing your profile photo.</li>
          <li><strong>Get a copy</strong> of your records, and ask what information we hold about you and who has accessed it.</li>
          <li><strong>Complain</strong> to us, and to a relevant authority if you are not satisfied with our answer.</li>
        </ul>
        <p>
          To use these rights, contact us. We may need to confirm your identity first, and will reply within a
          reasonable time and in any case within the period the law requires.
        </p>
      </Section>

      <Section title={S.children}>
        <p>
          The Service is not directed at children. A child under 18 may be registered and their account managed by a
          parent or legal guardian, who is responsible for it. If you believe a child has given us personal information
          without a guardian's consent, contact us and we will take appropriate steps.
        </p>
      </Section>

      <Section title={S.storage}>
        <p>
          Your information is stored on secure servers used by {org}. If a service provider processes information
          outside Bangladesh, we make sure it is protected to the standard described in this policy and as required by
          the laws of Bangladesh.
        </p>
      </Section>

      <Section title={S.changes}>
        <p>
          We may update this policy from time to time. The "Last updated" date at the top shows the latest version. If a
          change materially affects how we use your information, we will tell you in the app or by email before it takes
          effect.
        </p>
      </Section>

      <Section title={S.contact}>
        <p>For questions, requests or complaints about your privacy or this policy, contact:</p>
        <ContactDetails />
      </Section>
    </PublicLayout>
  );
}
