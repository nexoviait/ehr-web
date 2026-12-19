import { Link } from "react-router-dom";
import { ContactDetails, Contents, POLICY_DATE, PublicLayout, Section, Summary } from "@/components/public-page";
import { useSite } from "@/hooks/site";

const S = {
  acceptance: "1. Acceptance of these terms",
  definitions: "2. Definitions",
  eligibility: "3. Eligibility and your account",
  service: "4. The Service",
  emergency: "5. Not for medical emergencies",
  medical: "6. Medical information disclaimer",
  appointments: "7. Appointments",
  prescriptions: "8. Prescriptions, pharmacy and lab reports",
  fees: "9. Fees",
  use: "10. Acceptable use",
  content: "11. Your content",
  ip: "12. Intellectual property",
  privacy: "13. Privacy",
  availability: "14. Availability and changes to the Service",
  termination: "15. Suspension, termination and account deletion",
  disclaimers: "16. Disclaimers",
  liability: "17. Limitation of liability",
  indemnity: "18. Indemnity",
  law: "19. Governing law and disputes",
  changes: "20. Changes to these terms",
  general: "21. General",
  contact: "22. Contact us",
};

export default function Terms() {
  const site = useSite().data;
  const name = site?.site_name ?? "EHR-BD";
  const org = site?.clinic_name ?? name;
  const privacy = <Link to="/privacy-policy" className="font-medium text-primary">Privacy Policy</Link>;

  return (
    <PublicLayout title="Terms & Conditions" subtitle={`Last updated: ${POLICY_DATE}`}>
      <Summary>
        <p><strong>In short:</strong></p>
        <ul>
          <li>{name} helps you see and manage your health records with {org}.</li>
          <li>It is not an emergency service. In an emergency, call 999.</li>
          <li>Keep your password private and use the Service only for your own care, or for a person you are legally responsible for.</li>
          <li>You can delete your account at any time.</li>
        </ul>
      </Summary>

      <Contents items={Object.values(S)} />

      <Section title={S.acceptance}>
        <p>
          These Terms &amp; Conditions ("<strong>Terms</strong>") are a legal agreement between you and {org}
          ("<strong>we</strong>", "<strong>us</strong>", "<strong>our</strong>") for your use of {name}. By creating an
          account, signing in or otherwise using the Service, you agree to these Terms and to our {privacy}. If you do not
          agree, do not use the Service.
        </p>
      </Section>

      <Section title={S.definitions}>
        <ul>
          <li><strong>"Service"</strong> means {name}, including the website, the mobile app and the related application programming interface (API).</li>
          <li><strong>"Patient"</strong> means a person who uses the Service to access their own health information, or a parent or guardian acting for them.</li>
          <li><strong>"Staff"</strong> means doctors, pharmacy and laboratory staff and administrators authorised by {org}.</li>
          <li><strong>"Health records"</strong> means appointments, medical records, prescriptions, lab reports, vaccinations and related information in the Service.</li>
          <li><strong>"You"</strong> means the person using the Service.</li>
        </ul>
      </Section>

      <Section title={S.eligibility}>
        <ul>
          <li>You must be at least 18 years old, or use the Service through a parent or legal guardian who accepts these Terms for you.</li>
          <li>Give accurate, complete and current information, and keep it up to date.</li>
          <li>Each person may have one account. You may not create an account for someone else unless you are legally responsible for them.</li>
          <li>Keep your password confidential. You are responsible for all activity under your account.</li>
          <li>Tell us immediately if you suspect unauthorised use of your account.</li>
          <li>Staff accounts are given only to people authorised by {org} and may be used only for their duties.</li>
        </ul>
      </Section>

      <Section title={S.service}>
        <p>The Service lets patients, subject to the features available at the time:</p>
        <ul>
          <li>view their medical records, prescriptions, lab reports and vaccination history;</li>
          <li>find doctors and request, view and manage appointments;</li>
          <li>request renewal of a prescription;</li>
          <li>receive notifications about their care.</li>
        </ul>
        <p>It lets authorised staff record, review and share the care they provide.</p>
      </Section>

      <Section title={S.emergency}>
        <p>
          <strong>The Service is not for emergencies.</strong> Requests and messages may not be seen or answered
          immediately. If you have a medical emergency, call <strong>999</strong> or go to the nearest hospital emergency
          department straight away.
        </p>
      </Section>

      <Section title={S.medical}>
        <p>
          Health records in the Service are written by qualified healthcare professionals for your care. General
          information in the Service is not medical advice and does not replace a consultation with a doctor. Do not
          start, stop or change a treatment based only on information in the Service without talking to your doctor. If
          you think a record is wrong, tell us so it can be reviewed.
        </p>
      </Section>

      <Section title={S.appointments}>
        <ul>
          <li>An appointment request is not confirmed until {org} confirms it in the Service.</li>
          <li>We may need to reschedule or cancel an appointment, for example if a doctor is unavailable. We will tell you in the Service.</li>
          <li>Please cancel in good time if you cannot attend, so the slot can be offered to someone else.</li>
        </ul>
      </Section>

      <Section title={S.prescriptions}>
        <ul>
          <li>Prescriptions are issued by registered doctors and are valid only until the date shown on them.</li>
          <li>Each prescription has a code. Share it only with the pharmacy dispensing your medicine.</li>
          <li>A renewal request is only a request. The doctor decides whether to approve it.</li>
          <li>Lab reports are issued by our laboratory. Discuss your results with your doctor.</li>
        </ul>
      </Section>

      <Section title={S.fees}>
        <p>
          Using the Service is free for patients. Consultations, medicines, tests and other clinical services are charged
          by {org} at the point of care, according to its fees at the time. No payment is taken through the app.
        </p>
      </Section>

      <Section title={S.use}>
        <p>You agree not to:</p>
        <ul>
          <li>access, or try to access, any account, record or data that you are not authorised to see;</li>
          <li>impersonate anyone or give false information;</li>
          <li>misuse a prescription code, or try to obtain medicine you have not been prescribed;</li>
          <li>upload anything unlawful, false, harmful or malicious, or anything that infringes another person's rights;</li>
          <li>interfere with, overload or disrupt the Service, or get round any security or access control;</li>
          <li>copy, scrape, resell or reverse-engineer the Service, except where the law allows;</li>
          <li>use the Service for any unlawful purpose.</li>
        </ul>
      </Section>

      <Section title={S.content}>
        <p>
          You keep ownership of information you provide, such as your profile details and photo. You give {org} the right
          to store and use it as needed to provide the Service and your care, as described in the {privacy}. You are
          responsible for making sure that what you provide is accurate and lawful.
        </p>
      </Section>

      <Section title={S.ip}>
        <p>
          The Service, including its software, design, logos and text (other than your own content), belongs to {org} or
          its licensors and is protected by law. We give you a personal, non-transferable, revocable licence to use the
          Service for its intended purpose under these Terms. No other rights are granted.
        </p>
      </Section>

      <Section title={S.privacy}>
        <p>
          How we collect, use, share and protect your personal and health information is explained in our {privacy},
          which forms part of these Terms.
        </p>
      </Section>

      <Section title={S.availability}>
        <p>
          We work to keep the Service available, accurate and secure, but it may sometimes be unavailable because of
          maintenance, updates or events outside our control. We may add, change or remove features. When we make a
          significant change we will try to tell you in advance. You may need to update the app to keep using it.
        </p>
      </Section>

      <Section title={S.termination}>
        <ul>
          <li>
            You may delete your account at any time after signing in, under <strong>Profile → Security → Delete
            account</strong>. See the <Link to="/delete-account" className="font-medium text-primary">account deletion
            page</Link> for what is deleted and what the law requires us to keep.
          </li>
          <li>We may suspend or close an account that breaks these Terms, is used fraudulently, or puts patients, staff or the Service at risk. Where appropriate we will tell you why.</li>
          <li>Staff access ends when a person's role with {org} ends.</li>
          <li>Sections that by their nature should continue (for example disclaimers, limitation of liability and governing law) continue after your account ends.</li>
        </ul>
      </Section>

      <Section title={S.disclaimers}>
        <p>
          The Service is provided "as is" and "as available". To the fullest extent allowed by law, we do not give
          warranties that it will be uninterrupted, error-free or suitable for every purpose. Nothing in these Terms
          affects the duty of care our healthcare professionals owe you, or any rights you have that cannot be excluded by
          law.
        </p>
      </Section>

      <Section title={S.liability}>
        <p>
          To the fullest extent allowed by law, {org} is not liable for any indirect, incidental or consequential loss,
          or for loss caused by events outside our reasonable control, by your failure to keep your password secure, or by
          your breach of these Terms. Nothing in these Terms limits liability for death or personal injury caused by
          negligence, for fraud, or for anything else that cannot be limited by law.
        </p>
      </Section>

      <Section title={S.indemnity}>
        <p>
          You agree to compensate {org} for any loss or claim resulting from your misuse of the Service or your breach of
          these Terms, to the extent allowed by law.
        </p>
      </Section>

      <Section title={S.law}>
        <p>
          These Terms are governed by the laws of the People's Republic of Bangladesh. We encourage you to contact us
          first so we can try to resolve any concern informally. Any dispute that cannot be resolved this way is subject to
          the jurisdiction of the courts of Bangladesh.
        </p>
      </Section>

      <Section title={S.changes}>
        <p>
          We may update these Terms from time to time. The "Last updated" date at the top shows the latest version. If a
          change is significant, we will tell you in the app or by email before it takes effect. If you keep using the
          Service after a change takes effect, you accept the updated Terms. If you do not agree, stop using the Service and
          delete your account.
        </p>
      </Section>

      <Section title={S.general}>
        <ul>
          <li><strong>Entire agreement:</strong> these Terms and the Privacy Policy are the whole agreement between you and us about the Service.</li>
          <li><strong>Severability:</strong> if any part of these Terms is found invalid, the rest stays in effect.</li>
          <li><strong>No waiver:</strong> if we do not enforce a right straight away, we may still enforce it later.</li>
          <li><strong>Transfer:</strong> you may not transfer your rights under these Terms. We may transfer ours to a successor that continues to provide the Service, with notice to you.</li>
          <li><strong>Language:</strong> if these Terms are translated, the English version prevails.</li>
        </ul>
      </Section>

      <Section title={S.contact}>
        <p>For questions about these Terms, contact:</p>
        <ContactDetails />
      </Section>
    </PublicLayout>
  );
}
