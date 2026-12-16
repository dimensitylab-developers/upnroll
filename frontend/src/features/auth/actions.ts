"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { connectDB } from "@/server/db/connect";
import { User } from "@/server/models/User";
import { FighterProfile } from "@/server/models/FighterProfile";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { createSession, destroySession, getSession } from "@/server/auth/session";
import { writeAuditLog } from "@/server/audit/log";
import {
  checkDistributedAuthRateLimit,
  recordAuthFailure,
  resetAuthFailures,
} from "@/server/http/rateLimit";
import { getClientIp } from "@/server/http/clientIp";
import { loginSchema } from "./schemas";
import { registerSchema } from "@/features/fighters/grappler-schema";
import { sendVerificationCode, confirmVerificationCode } from "@/server/services/verificationMail";
import { isSafeAppPath, resolveAuthReturnPath } from "@/lib/safe-app-path";

export type AuthActionState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

const DB_UNAVAILABLE =
  "Could not reach the database. Check your connection and try again in a moment.";

function isDbConnectivityError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String(err.name) : "";
  return (
    name === "MongoNetworkTimeoutError" ||
    name === "MongoNetworkError" ||
    name === "MongoServerSelectionError" ||
    name === "MongooseServerSelectionError"
  );
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `${base || "fighter"}-${randomBytes(2).toString("hex")}`;
}

export async function registerAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const ip = await getClientIp();
  const rawEmail = String(formData.get("email") ?? "").trim().toLowerCase();
  const rate = await checkDistributedAuthRateLimit({
    action: "register",
    ip,
    accountKey: rawEmail || undefined,
  });
  if (!rate.allowed) {
    return { error: `Too many attempts. Try again in about ${rate.retryAfterSeconds}s.` };
  }

  const parsed = registerSchema.safeParse({
    displayName: formData.get("displayName"),
    mobile: formData.get("mobile"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const { displayName, mobile, email, password } = parsed.data;

  let mailDelayed = false;
  try {
    await connectDB();

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return { error: "An account with this email already exists." };
    }

    const passwordHash = await hashPassword(password);
    // Public registration only ever creates GRAPPLER accounts — see Part M:
    // admin accounts are created exclusively via scripts/create-admin.ts.
    const user = await User.create({
      email,
      passwordHash,
      role: "GRAPPLER",
      emailVerified: false,
      displayName,
    });

    let slug = slugify(displayName);
    for (let attempt = 0; attempt < 5; attempt++) {
      const taken = await FighterProfile.findOne({ slug }).lean();
      if (!taken) break;
      slug = slugify(displayName);
    }
    const profile = await FighterProfile.create({
      userId: user._id,
      slug,
      displayName,
      mobile,
      discipline: "No-Gi",
    });

    await writeAuditLog({ actorId: String(user._id), action: "USER_REGISTERED", targetType: "User", targetId: String(user._id) });
    await writeAuditLog({
      actorId: String(user._id),
      action: "FIGHTER_PROFILE_CREATED",
      targetType: "FighterProfile",
      targetId: String(profile._id),
    });
    const delivery = await sendVerificationCode(String(user._id), email);
    mailDelayed = !delivery.delivered;
  } catch (err) {
    if (isDbConnectivityError(err)) return { error: DB_UNAVAILABLE };
    throw err;
  }

  const from = String(formData.get("from") ?? "");
  const verifyParams = new URLSearchParams({ email });
  if (mailDelayed) verifyParams.set("mail", "delayed");
  if (isSafeAppPath(from)) verifyParams.set("from", from);
  redirect(`/verify?${verifyParams.toString()}`);
}

export async function loginAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const ip = await getClientIp();
  const rawEmail = String(formData.get("email") ?? "").trim().toLowerCase();
  const rate = await checkDistributedAuthRateLimit({
    action: "login",
    ip,
    accountKey: rawEmail || undefined,
  });
  if (!rate.allowed) {
    return { error: `Too many attempts. Try again in about ${rate.retryAfterSeconds}s.` };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const { email, password } = parsed.data;

  let role: string;
  try {
    await connectDB();

    const user = await User.findOne({ email });
    const genericError = { error: "Incorrect email or password." };

    if (!user || user.status !== "ACTIVE") {
      await recordAuthFailure("login", email);
      return genericError;
    }
    if (user.emailVerified === false) {
      return { error: "Confirm the code we sent to your email before you sign in." };
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await recordAuthFailure("login", email);
      return genericError;
    }

    await resetAuthFailures("login", email);
    await createSession(String(user._id));
    await writeAuditLog({ actorId: String(user._id), action: "USER_LOGIN", targetType: "User", targetId: String(user._id) });
    role = user.role;
  } catch (err) {
    if (isDbConnectivityError(err)) return { error: DB_UNAVAILABLE };
    throw err;
  }

  // Drop cached public pages so the header switches from Sign In / Sign up to Dashboard.
  revalidatePath("/", "layout");
  if (role === "ADMIN") {
    redirect("/admin");
  }
  const from = String(formData.get("from") ?? "");
  // Signing in from the home page lands on the dashboard rather than back on the public page.
  const destination = resolveAuthReturnPath(from, { current: "/login", fallback: "/grappler/dashboard" });
  redirect(destination === "/" ? "/grappler/dashboard" : destination);
}

export async function verifyEmailAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const ip = await getClientIp();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const rate = await checkDistributedAuthRateLimit({
    action: "verify",
    ip,
    accountKey: email || undefined,
  });
  if (!rate.allowed) {
    return { error: `Too many attempts. Try again in about ${rate.retryAfterSeconds}s.` };
  }

  const code = String(formData.get("code") ?? "");
  if (!email || !code.trim()) return { error: "Enter the code from your email." };

  const confirmed = await confirmVerificationCode(email, code);
  if (!confirmed) {
    await recordAuthFailure("verify", email);
    return { error: "That code does not match, or it has expired." };
  }

  await resetAuthFailures("verify", email);

  await createSession(confirmed.userId);
  await writeAuditLog({
    actorId: confirmed.userId,
    action: "USER_LOGIN",
    targetType: "User",
    targetId: confirmed.userId,
    after: { via: "email_verify" },
  });
  revalidatePath("/", "layout");
  const from = String(formData.get("from") ?? "");
  redirect(isSafeAppPath(from) && from !== "/" ? from : "/grappler/dashboard");
}

export async function resendCodeAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const ip = await getClientIp();
  const email = String(formData.get("email") ?? "").toLowerCase().trim();
  const rate = await checkDistributedAuthRateLimit({
    action: "resend",
    ip,
    accountKey: email || undefined,
  });
  if (!rate.allowed) {
    return { error: `Too many attempts. Try again in about ${rate.retryAfterSeconds}s.` };
  }

  try {
    await connectDB();
    const user = await User.findOne({ email }).lean();
    if (user && user.emailVerified === false) {
      const delivery = await sendVerificationCode(String(user._id), email);
      if (!delivery.delivered) {
        return {
          error: "Our email service is temporarily delayed. We queued a retry — check your inbox in a minute or try resending again.",
        };
      }
    }
    return { error: "If this account is waiting on a code, a new one is on its way." };
  } catch (err) {
    if (isDbConnectivityError(err)) return { error: DB_UNAVAILABLE };
    return { error: "Could not send a new code right now. Please try again shortly." };
  }
}

export async function logoutAction(): Promise<void> {
  const current = await getSession();
  await destroySession();
  if (current) {
    await writeAuditLog({
      actorId: String(current.user._id),
      action: "USER_LOGOUT",
      targetType: "User",
      targetId: String(current.user._id),
    });
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
