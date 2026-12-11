import type { Metadata } from "next";
import Link from "next/link";
import { cachedPublishedContent } from "@/lib/public-reads";

export const metadata: Metadata = { title: "Policies" };

const LEGAL_DOCUMENTS = [
  {
    href: "/privacy-policy",
    title: "Privacy Policy",
    description:
      "How Up 'n Roll collects, uses, stores, and protects account, Google Sign-In, and athlete registration data.",
  },
  {
    href: "/terms",
    title: "Terms & Conditions",
    description:
      "Platform terms governing athlete accounts, registrations, payments, event rules, and liability.",
  },
] as const;

export default async function PublicPoliciesPage() {
  const policies = await cachedPublishedContent("POLICY");

  return (
    <main className="route-enter min-h-screen bg-background halftone-bg px-4 pt-5 pb-14 sm:px-6 sm:pt-7 sm:pb-16">
      <div className="mx-auto max-w-3xl">
        <div className="mb-5 sm:mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
            House documents
          </p>
          <h1 className="mt-1.5 inline-flex max-w-full items-stretch -skew-x-12 border-2 border-black shadow-[6px_6px_0_0_#000]">
            <span className="w-3 bg-brand-red sm:w-4" aria-hidden="true" />
            <span className="bg-brand-red px-5 py-2 text-display text-2xl font-semibold uppercase tracking-wide text-white sm:px-7 sm:py-2.5 sm:text-4xl">
              <span className="inline-block skew-x-12">Policies</span>
            </span>
            <span className="w-6 bg-brand-red sm:w-10" aria-hidden="true" />
          </h1>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {LEGAL_DOCUMENTS.map((doc) => (
            <Link
              key={doc.href}
              href={doc.href}
              className="group flex flex-col justify-between border-[3px] border-black bg-[#faf8f5] p-5 shadow-[6px_6px_0_0_#000] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[8px_8px_0_0_var(--color-brand-red)]"
            >
              <div>
                <p className="text-display text-xl font-semibold uppercase tracking-wide text-foreground">
                  {doc.title}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{doc.description}</p>
              </div>
              <span className="mt-4 inline-flex text-xs font-bold uppercase tracking-wider text-brand-red">
                Read document →
              </span>
            </Link>
          ))}
        </div>

        {policies.length > 0 && (
          <div className="mt-8 space-y-4">
            {policies.map((p) => (
              <article
                key={String(p._id)}
                className="border-[3px] border-black bg-white p-5 shadow-[6px_6px_0_0_#000]"
              >
                <h2 className="text-display text-lg font-semibold uppercase tracking-wide">{p.title}</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/85">{p.body}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
