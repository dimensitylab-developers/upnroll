import { requireActor } from "@/server/auth/session";
import { listOpenDivisionsForRegistration } from "@/server/services/registrationService";
import { getFighterProfile } from "@/server/services/fighterService";
import { NewRegistrationForm } from "@/features/registrations/new-registration-form";
import type { GrapplerDefaults } from "@/features/fighters/grappler-form";
import { normalizeWeightBand } from "@/features/fighters/weight-bands";

/** Session/DB-bound route; allow blocking navigation under Cache Components. */
export const instant = false;

function yesNo(value: boolean | undefined) {
  return value ? "yes" : "no";
}

export default async function NewRegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  const actor = await requireActor("GRAPPLER");
  const [{ event: rawEventId }, divisions, profile] = await Promise.all([
    searchParams,
    listOpenDivisionsForRegistration(actor),
    getFighterProfile(actor),
  ]);

  const openEventIds = new Set(divisions.map((division) => String(division.eventId)));
  const initialEventId = rawEventId && openEventIds.has(rawEventId) ? rawEventId : "";

  const imageVersion = profile?.updatedAt ? String(new Date(profile.updatedAt).getTime()) : "0";
  const defaults: GrapplerDefaults = {
    displayName: profile?.displayName ?? "",
    dateOfBirth: profile?.dateOfBirth ?? "",
    age: profile ? String(profile.age ?? "") : "",
    gender: profile?.gender ?? "",
    mobile: profile?.mobile ?? "",
    nationality: profile?.nationality ?? "",
    cityState: profile?.cityState ?? "",
    emergencyContactName: profile?.emergencyContactName ?? "",
    emergencyContactMobile: profile?.emergencyContactMobile ?? "",
    emergencyRelationship: profile?.emergencyRelationship ?? "",
    bloodGroup: profile?.bloodGroup ?? "",
    instagramHandle: profile?.instagramHandle ?? "",
    academy: profile?.academy ?? "",
    headCoach: profile?.headCoach ?? "",
    beltRank: profile?.beltRank ?? "",
    yearsTraining: profile ? String(profile.yearsTraining ?? 0) : "",
    pastRecord: profile?.pastRecord ?? "",
    weightDivision: normalizeWeightBand(profile?.weightDivision ?? "", profile?.gender ?? ""),
    heardAbout: profile?.heardAbout ?? "",
    hasMedicalCondition: profile ? yesNo(Boolean(profile.hasMedicalCondition)) : "",
    medicalConditionDetail: profile?.medicalConditionDetail ?? "",
    hasAllergies: profile ? yesNo(Boolean(profile.hasAllergies)) : "",
    allergiesDetail: profile?.allergiesDetail ?? "",
    takingMedication: profile ? yesNo(Boolean(profile.takingMedication)) : "",
    medicallyFit: profile ? yesNo(Boolean(profile.medicallyFit)) : "",
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl manga-panel overflow-visible p-6 sm:p-8">
      <h1 className="mb-2 text-display text-2xl font-semibold">Register for an event</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Choose the event you are entering, complete your grappler details, upload identity proof, pick Beginner or Intermediate and a weight class that matches your gender, then continue to payment.
      </p>
      <NewRegistrationForm
        divisions={divisions.map((division) => ({
          id: String(division._id),
          eventId: String(division.eventId),
          name: division.name,
          discipline: division.discipline,
          eventName: division.event?.name ?? "Unknown event",
          experienceLevel:
            division.experienceLevel === "BEGINNER" || division.experienceLevel === "INTERMEDIATE"
              ? division.experienceLevel
              : "",
          gender: division.gender === "MALE" || division.gender === "FEMALE" ? division.gender : "",
          weightBand: division.weightBand ?? "",
        }))}
        defaults={defaults}
        hasAadhaarImage={Boolean(profile?.aadhaarImageKey)}
        aadhaarImageVersion={imageVersion}
        hasParentalConsentImage={Boolean(profile?.parentalConsentImageKey)}
        parentalConsentImageVersion={imageVersion}
        waiverAcceptedAt={profile?.waiverAcceptedAt ? new Date(profile.waiverAcceptedAt).toISOString() : null}
        initialEventId={initialEventId}
      />
    </div>
  );
}
