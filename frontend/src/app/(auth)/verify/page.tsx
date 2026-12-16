import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyForm } from "@/features/auth/verify-form";
import { isSafeAppPath } from "@/lib/safe-app-path";

export const metadata: Metadata = { title: { absolute: "Confirm your email — Up 'n Roll" } };

export default function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; from?: string; mail?: string }>;
}) {
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-display mb-2 text-2xl font-semibold">Confirm your email</h1>
      <Suspense fallback={<VerifyFallback />}>
        <VerifyChrome searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function VerifyFallback() {
  return (
    <>
      <p className="mb-6 text-sm text-muted-foreground">Enter the code from your email.</p>
      <VerifyForm email="" />
    </>
  );
}

async function VerifyChrome({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; from?: string; mail?: string }>;
}) {
  const { email = "", from: rawFrom, mail } = await searchParams;
  const from = isSafeAppPath(rawFrom) ? rawFrom : undefined;
  const delayed = mail === "delayed";
  return (
    <>
      {delayed ? (
        <p className="mb-6 border-2 border-black bg-amber-50 p-3 text-xs leading-relaxed text-foreground">
          Your account was created, but our email service is temporarily delayed. We&apos;ve queued your verification
          code to send automatically to <strong>{email || "your email"}</strong> — wait a minute or click{" "}
          <strong>Resend code</strong> below.
        </p>
      ) : (
        <p className="mb-6 text-sm text-muted-foreground">
          {email ? `We sent a code to ${email}.` : "Enter the code from your email."}
        </p>
      )}
      <VerifyForm email={email} from={from} />
    </>
  );
}
