"use server";

import { revalidatePath } from "next/cache";
import { invalidatePublicTags } from "@/lib/public-tags";
import { requireActor } from "@/server/auth/session";
import { connectDB } from "@/server/db/connect";
import { createRegistration, withdrawRegistration } from "@/server/services/registrationService";
import { updateFighterProfile } from "@/server/services/fighterService";
import { FighterProfile } from "@/server/models/FighterProfile";
import { Registration } from "@/server/models/Registration";
import { ACTIVE_REGISTRATION_STATUSES } from "@/server/services/registrationStateMachine";
import { ConflictError, toAppError } from "@/server/http/errors";
import { createRegistrationSchema } from "./schemas";
import {
  grapplerDefaultsFromForm,
  grapplerDetailsSchema,
  grapplerFieldIssues,
  grapplerFromForm,
  isMinorAge,
  toProfileFields,
} from "@/features/fighters/grappler-schema";
import {
  readAadhaarImage,
  readParentalConsentImage,
  saveAadhaarImage,
  saveParentalConsentImage,
} from "@/server/services/profilePhoto";

export type RegistrationActionState = {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: ReturnType<typeof grapplerDefaultsFromForm>;
  formKey?: string;
  /** Client navigates here  avoid redirect() after updateTag with useActionState. */
  redirectTo?: string;
};

function keepForm(formData: FormData, patch: RegistrationActionState): RegistrationActionState {
  return {
    ...patch,
    values: grapplerDefaultsFromForm(formData),
    formKey: `registration-${Date.now()}`,
  };
}

function paymentPath(registrationId: string) {
  return `/grappler/registrations/${registrationId}/payment`;
}

async function existingActiveRegistrationId(userId: string, divisionId: string): Promise<string | null> {
  await connectDB();
  const existing = await Registration.findOne({
    userId,
    divisionId,
    status: { $in: ACTIVE_REGISTRATION_STATUSES },
  })
    .select("_id")
    .lean();
  return existing ? String(existing._id) : null;
}

export async function createRegistrationAction(
  _prevState: RegistrationActionState,
  formData: FormData
): Promise<RegistrationActionState> {
  const actor = await requireActor("GRAPPLER");

  const registrationParsed = createRegistrationSchema.safeParse({
    divisionId: formData.get("divisionId"),
    consent: formData.get("consent"),
    agreement: formData.get("agreement"),
  });
  if (!registrationParsed.success) {
    return keepForm(formData, {
      error: registrationParsed.error.issues[0]?.message ?? "Select a division.",
    });
  }

  const grapplerParsed = grapplerDetailsSchema.safeParse(grapplerFromForm(formData));
  if (!grapplerParsed.success) {
    return keepForm(formData, { fieldErrors: grapplerParsed.error.flatten().fieldErrors });
  }
  const minor = isMinorAge(grapplerParsed.data.age);
  const issues = grapplerFieldIssues(
    { ...grapplerParsed.data, parentalConsent: String(formData.get("parentalConsent") ?? "") },
    { requireParentalConsent: minor }
  );
  if (Object.keys(issues).length > 0) return keepForm(formData, { fieldErrors: issues });

  const aadhaar = await readAadhaarImage(formData.get("aadhaarImage"));
  if ("error" in aadhaar) return keepForm(formData, { error: aadhaar.error });

  const parentalConsent = await readParentalConsentImage(formData.get("parentalConsentImage"));
  if ("error" in parentalConsent) return keepForm(formData, { error: parentalConsent.error });

  const divisionId = registrationParsed.data.divisionId;

  try {
    const existing = await FighterProfile.findOne({ userId: actor.userId })
      .select("aadhaarImageKey parentalConsentImageKey")
      .lean();
    if ("empty" in aadhaar && !existing?.aadhaarImageKey) {
      return keepForm(formData, {
        error: "Add an identity proof image.",
        fieldErrors: { aadhaarImage: ["Add an identity proof image."] },
      });
    }
    if (minor && "empty" in parentalConsent && !existing?.parentalConsentImageKey) {
      return keepForm(formData, {
        error: "Upload a signed parental consent form.",
        fieldErrors: { parentalConsentImage: ["Upload a signed parental consent form."] },
      });
    }
    const aadhaarImageKey =
      "bytes" in aadhaar
        ? await saveAadhaarImage(actor, aadhaar.bytes, aadhaar.ext, existing?.aadhaarImageKey ?? "")
        : undefined;
    const parentalConsentImageKey =
      "bytes" in parentalConsent
        ? await saveParentalConsentImage(actor, parentalConsent.bytes, parentalConsent.ext, existing?.parentalConsentImageKey ?? "")
        : undefined;

    await updateFighterProfile(actor, {
      ...toProfileFields(grapplerParsed.data),
      aadhaarImageKey,
      parentalConsentImageKey,
      waiverAcceptedAt: new Date(),
    });

    const couponId = String(formData.get("couponId") ?? "").trim() || null;
    const reservationIntentId = String(formData.get("reservationIntentId") ?? "").trim() || null;

    const { registration } = await createRegistration(actor, divisionId, {
      consent: true,
      agreement: true,
    }, {
      couponId,
      reservationIntentId,
    });
    invalidatePublicTags(["schedule", "rankings", "fighters"]);
    return { redirectTo: paymentPath(String(registration._id)) };
  } catch (err) {
    const conflict =
      err instanceof ConflictError ||
      (err instanceof Error && /already have an active registration/i.test(err.message));
    if (conflict) {
      const existingId = await existingActiveRegistrationId(actor.userId, divisionId);
      if (existingId) return { redirectTo: paymentPath(existingId) };
    }
    return keepForm(formData, { error: toAppError(err).message });
  }
}

export async function withdrawRegistrationAction(
  _prevState: RegistrationActionState,
  formData: FormData
): Promise<RegistrationActionState> {
  const actor = await requireActor("ADMIN");
  const registrationId = String(formData.get("registrationId") ?? "");
  if (!registrationId) return { error: "Missing registration." };
  try {
    const registration = await withdrawRegistration(actor, registrationId);
    invalidatePublicTags(["schedule", "rankings", "fighters"]);
    revalidatePath(`/admin/events/${String(registration.eventId)}`);
  } catch (err) {
    return { error: toAppError(err).message };
  }
  return {};
}
