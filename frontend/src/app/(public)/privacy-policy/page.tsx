import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Up 'n Roll collects, uses, stores, and protects athlete, account, and Google Sign-In data.",
  alternates: { canonical: "/privacy-policy" },
};

const LAST_UPDATED = "12 December 2026";

export default function PrivacyPolicyPage() {
  return (
    <main className="route-enter min-h-screen bg-background halftone-bg px-4 pt-5 pb-14 sm:px-6 sm:pt-7 sm:pb-16">
      <div className="mx-auto max-w-4xl">
        <div className="mb-5 sm:mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
            Legal &amp; data protection · Last updated {LAST_UPDATED}
          </p>
          <h1 className="mt-1.5 inline-flex max-w-full items-stretch -skew-x-12 border-2 border-black shadow-[6px_6px_0_0_#000]">
            <span className="w-3 bg-brand-red sm:w-4" aria-hidden="true" />
            <span className="bg-brand-red px-5 py-2 text-display text-2xl font-semibold uppercase tracking-wide text-white sm:px-7 sm:py-2.5 sm:text-4xl">
              <span className="inline-block skew-x-12">Privacy Policy</span>
            </span>
            <span className="w-6 bg-brand-red sm:w-10" aria-hidden="true" />
          </h1>
        </div>

        <article className="overflow-hidden border-[3px] border-black bg-white shadow-[8px_8px_0_0_#000]">
          <div className="h-2.5 bg-brand-red" aria-hidden="true" />
          <div className="space-y-7 p-5 text-sm leading-relaxed text-foreground/85 sm:p-8 sm:text-[15px]">
            <p>
              This Privacy Policy explains how <strong>Up &apos;n Roll</strong> (available at{" "}
              <a
                href="https://upnroll.in"
                className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
              >
                https://upnroll.in
              </a>
              ) collects, uses, stores, and protects personal information when you browse our website, sign in with
              email or Google, create a grappler profile, or register for tournaments.
            </p>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                1. Information We Collect
              </h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong className="text-foreground">Account &amp; Authentication Information:</strong> Email address,
                  display name, hashed password (for email sign-up), and email verification status.
                </li>
                <li>
                  <strong className="text-foreground">Google Sign-In (Google OAuth 2.0) Data:</strong> When you choose{" "}
                  <em>Continue with Google</em>, we request only the basic OpenID Connect scopes (
                  <code>openid</code>, <code>email</code>, and <code>profile</code>) to receive your verified Google
                  email address and display name. We do <strong>not</strong> access your Google Drive, Gmail messages,
                  Contacts, Calendar, or any other Google Workspace data.
                </li>
                <li>
                  <strong className="text-foreground">Grappler Profile &amp; Registration Details:</strong> Date of
                  birth, age, gender, mobile number, nationality, city/state, academy/gym, coach name, belt rank, years
                  training, competition record, weight division, emergency contact details, blood group, medical fitness
                  and allergy/medication disclosures, and optional profile photo.
                </li>
                <li>
                  <strong className="text-foreground">Verification &amp; Payment Records:</strong> Private government ID
                  (Aadhaar) image, signed parental consent form (for athletes under 18), and UPI payment UTR references
                  and screenshots uploaded to confirm tournament entry.
                </li>
                <li>
                  <strong className="text-foreground">Technical &amp; Security Logs:</strong> Essential HTTP-only
                  session cookies, IP addresses for rate limiting, and audit logs of account and tournament actions.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                2. How We Use Your Information &amp; Google User Data
              </h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>Authenticate your account via email/password or Google Sign-In and maintain your login session.</li>
                <li>Manage event registrations, verify UPI entry payments, and process cancellation or spot-transfer requests.</li>
                <li>Build fair tournament brackets (including teammate separation), publish match schedules, score live bouts, and compute Road to Superfight rankings.</li>
                <li>Send transactional emails such as email verification codes, registration confirmations, and fight-day reminders.</li>
                <li>Ensure athlete safety, age verification, emergency readiness, and platform security.</li>
              </ul>
              <p className="border-l-4 border-brand-red bg-[#f7f4ef] px-4 py-3 text-xs leading-relaxed text-foreground sm:text-sm">
                <strong>Google API Services User Data Policy:</strong> Up &apos;n Roll&apos;s use and transfer of
                information received from Google APIs strictly adhere to the{" "}
                <a
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
                >
                  Google API Services User Data Policy
                </a>
                , including the Limited Use requirements. Google user data is used exclusively to sign you into your Up
                &apos;n Roll account and pre-fill your display name; we never sell, rent, or use Google user data for
                advertising, marketing profiling, or training AI/ML models.
              </p>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                3. Public Profile vs. Private Data
              </h2>
              <p>
                To run public brackets and leaderboards, your public grappler profile displays only your{" "}
                <strong>display name, profile photo, academy/gym, discipline, belt rank, weight division, and match record/rankings</strong>.
              </p>
              <p>
                Your email address, mobile number, date of birth, Aadhaar image, signed parental consent, emergency
                contacts, medical notes, and payment screenshots are kept <strong>private</strong> and are accessible
                only to you and authorized Up &apos;n Roll tournament administrators.
              </p>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                4. Data Storage, Security &amp; Third-Party Services
              </h2>
              <p>
                We store application data and private uploaded documents securely using MongoDB Atlas (including private
                GridFS document storage), host the web application on Vercel, and send transactional emails over
                authenticated SMTP. Passwords are stored using salted cryptographic hashing, and sessions use signed,
                HTTP-only cookies. We do not sell your personal information to third parties.
              </p>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                5. Athletes Under 18
              </h2>
              <p>
                Athletes under 18 years of age may participate only with verified parent or legal guardian consent,
                including a signed parental consent upload reviewed by tournament administrators.
              </p>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                6. Data Retention, Deletion &amp; Revoking Google Access
              </h2>
              <p>
                We retain account and tournament records for as long as your account is active and as needed to maintain
                accurate tournament results, rankings, payment verification, and legal compliance.
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  You can revoke Up &apos;n Roll&apos;s Google Sign-In access at any time from your{" "}
                  <a
                    href="https://myaccount.google.com/permissions"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
                  >
                    Google Account permissions page
                  </a>
                  .
                </li>
                <li>
                  To request access, correction, or deletion of your account and private uploaded documents, email{" "}
                  <a
                    href="mailto:info.upnroll@gmail.com"
                    className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
                  >
                    info.upnroll@gmail.com
                  </a>{" "}
                  from your registered email address.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                7. Contact Us
              </h2>
              <p>
                Questions about this Privacy Policy or your personal data can be sent to{" "}
                <a
                  href="mailto:info.upnroll@gmail.com"
                  className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
                >
                  info.upnroll@gmail.com
                </a>{" "}
                or via Instagram{" "}
                <a
                  href="https://www.instagram.com/up.n.roll/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
                >
                  @up.n.roll
                </a>
                . You can also review our{" "}
                <Link
                  href="/terms"
                  className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
                >
                  Terms &amp; Conditions
                </Link>
                .
              </p>
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}
