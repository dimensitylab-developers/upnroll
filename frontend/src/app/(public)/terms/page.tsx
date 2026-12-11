import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description:
    "Terms and Conditions governing use of the Up 'n Roll website, athlete accounts, tournament registrations, payments, and events.",
  alternates: { canonical: "/terms" },
};

const LAST_UPDATED = "12 December 2026";

export default function TermsPage() {
  return (
    <main className="route-enter min-h-screen bg-background halftone-bg px-4 pt-5 pb-14 sm:px-6 sm:pt-7 sm:pb-16">
      <div className="mx-auto max-w-4xl">
        <div className="mb-5 sm:mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
            Platform &amp; event terms · Last updated {LAST_UPDATED}
          </p>
          <h1 className="mt-1.5 inline-flex max-w-full items-stretch -skew-x-12 border-2 border-black shadow-[6px_6px_0_0_#000]">
            <span className="w-3 bg-brand-red sm:w-4" aria-hidden="true" />
            <span className="bg-brand-red px-5 py-2 text-display text-2xl font-semibold uppercase tracking-wide text-white sm:px-7 sm:py-2.5 sm:text-4xl">
              <span className="inline-block skew-x-12">Terms &amp; Conditions</span>
            </span>
            <span className="w-6 bg-brand-red sm:w-10" aria-hidden="true" />
          </h1>
        </div>

        <article className="overflow-hidden border-[3px] border-black bg-white shadow-[8px_8px_0_0_#000]">
          <div className="h-2.5 bg-brand-red" aria-hidden="true" />
          <div className="space-y-7 p-5 text-sm leading-relaxed text-foreground/85 sm:p-8 sm:text-[15px]">
            <p>
              Welcome to <strong>Up &apos;n Roll</strong> (
              <a
                href="https://upnroll.in"
                className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
              >
                https://upnroll.in
              </a>
              ), a Brazilian Jiu-Jitsu and No-Gi grappling tournament platform operated in India. By creating an
              account, signing in with Google or email, browsing this website, or registering for any Up &apos;n Roll
              event, you agree to these Terms &amp; Conditions and our{" "}
              <Link
                href="/privacy-policy"
                className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
              >
                Privacy Policy
              </Link>
              .
            </p>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                1. Accounts &amp; Authentication
              </h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  You may register using an email address and password or via <strong>Google Sign-In</strong>. You are
                  responsible for keeping your credentials secure and for all activity under your account.
                </li>
                <li>
                  All profile details (including age, belt rank, weight class, academy, and competition history) must be
                  truthful and accurate. Providing false or misleading information may result in disqualification
                  without refund and suspension of your account.
                </li>
                <li>
                  Competitors under 18 years of age must have parent or legal guardian permission and submit a signed
                  parental consent form before competing.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                2. Event Registration, Fees &amp; Refunds
              </h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  A tournament seat is confirmed only after your UPI payment (UTR and screenshot) is submitted and
                  manually verified by an Up &apos;n Roll administrator. Submitting duplicate or fraudulent payment
                  proofs will result in rejection or account suspension.
                </li>
                <li>
                  <strong className="text-foreground">Cancellations &amp; Transfers:</strong> Full refunds are not
                  available for cancellations. You may request to transfer your spot to another eligible athlete through
                  your dashboard. A 50% cancellation fee may apply for cancellations within one month of the event, and
                  any approved refund is processed manually by the organisers. No refunds are initiated on event day,
                  before a match, or after a match.
                </li>
                <li>
                  <strong className="text-foreground">Weight Class Changes:</strong> If you cannot make your registered
                  weight class on event day, no refund is issued, though you may move to an appropriate weight class
                  subject to organiser approval.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                3. Tournament Rules, Brackets &amp; Rankings
              </h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  All competitors must comply with the published event ruleset, approved No-Gi attire (rashguard and
                  grappling shorts/spats with no zippers, pockets, or hard objects), and a compulsory mouthguard.
                </li>
                <li>
                  Organisers reserve the right to merge divisions (for example, where fewer than 4 athletes register in
                  a weight class) and, where necessary, pair athletes from the same academy.
                </li>
                <li>
                  Referee decisions on the mat are final. Road to Superfight points, medal eligibility (minimum 4
                  athletes), Superfight qualification (minimum 8 athletes), and belt-promotion rules follow the
                  published rules in the{" "}
                  <Link
                    href="/rankings"
                    className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
                  >
                    Rankings
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/events"
                    className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
                  >
                    Events
                  </Link>{" "}
                  sections.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                4. Assumption of Risk, Medical Fitness &amp; Liability
              </h2>
              <p>
                Brazilian Jiu-Jitsu and No-Gi grappling are contact combat sports that carry inherent risks of physical
                injury. By registering and competing, you confirm that you are medically fit to compete and enter
                voluntarily by your own choice.
              </p>
              <p>
                To the fullest extent permitted by applicable law, Up &apos;n Roll, its founder, organisers, officials,
                venue owners, sponsors, and participating gyms/coaches are not liable for any injury, loss, damage, or
                medical expenses incurred while training for, travelling to, or participating in an event. Personal
                medical insurance is strongly recommended.
              </p>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                5. Media &amp; Promotional Rights
              </h2>
              <p>
                By participating in an Up &apos;n Roll event, you grant Up &apos;n Roll permission to photograph, film,
                and publish event footage, results, brackets, and public grappler profile cards across our website and
                social channels for tournament coverage and promotion.
              </p>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                6. Acceptable Use &amp; Platform Rights
              </h2>
              <p>
                You agree not to misuse the platform, attempt unauthorized access to admin or judge portals, scrape
                private athlete data, bypass rate limits, or disrupt tournament operations. We may suspend or terminate
                accounts that violate these Terms or engage in unsportsmanlike conduct.
              </p>
            </section>

            <section className="space-y-2.5 border-t border-dashed border-black/25 pt-6">
              <h2 className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                7. Changes &amp; Governing Law
              </h2>
              <p>
                We may update these Terms &amp; Conditions from time to time; the updated date will be shown at the top
                of this page. Continued use of Up &apos;n Roll after updates constitutes acceptance of the revised
                Terms. These Terms are governed by the laws of India.
              </p>
              <p>
                For questions regarding these Terms, contact us at{" "}
                <a
                  href="mailto:info.upnroll@gmail.com"
                  className="font-semibold text-brand-red underline underline-offset-2 hover:text-foreground"
                >
                  info.upnroll@gmail.com
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}
