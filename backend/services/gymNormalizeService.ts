import "server-only";
import { connectDB } from "@/server/db/connect";
import { assertAdmin, type Actor } from "@/server/auth/actor";
import { Event } from "@/server/models/Event";
import { Division } from "@/server/models/Division";
import { Registration } from "@/server/models/Registration";
import { FighterProfile } from "@/server/models/FighterProfile";
import { writeAuditLog } from "@/server/audit/log";
import { NotFoundError, ValidationError } from "@/server/http/errors";
import { requireObjectId } from "@/server/validation/objectId";

export type EventGymRow = {
  userId: string;
  registrationId: string;
  displayName: string;
  academy: string;
  divisionId: string;
  divisionName: string;
  gender: string;
  weightBand: string;
  experienceLevel: string;
};

function canonicalAcademy(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

/** Confirmed registrants for an event with the academy string used on the board / brackets. */
export async function listEventGymRoster(actor: Actor, eventId: string): Promise<EventGymRow[]> {
  assertAdmin(actor);
  requireObjectId(eventId, "event");
  await connectDB();

  const event = await Event.findById(eventId).select("_id").lean();
  if (!event) throw new NotFoundError("Event not found.");

  const registrations = await Registration.find({ eventId, status: "CONFIRMED" })
    .select("_id userId divisionId")
    .lean();
  if (registrations.length === 0) return [];

  const userIds = [...new Set(registrations.map((row) => String(row.userId)))];
  const divisionIds = [...new Set(registrations.map((row) => String(row.divisionId)))];
  const [profiles, divisions] = await Promise.all([
    FighterProfile.find({ userId: { $in: userIds } }).select("userId displayName academy gym").lean(),
    Division.find({ _id: { $in: divisionIds } }).select("name gender weightBand experienceLevel").lean(),
  ]);
  const profileByUser = new Map(profiles.map((row) => [String(row.userId), row]));
  const divisionById = new Map(divisions.map((row) => [String(row._id), row]));

  const rows: EventGymRow[] = [];
  for (const registration of registrations) {
    const profile = profileByUser.get(String(registration.userId));
    const division = divisionById.get(String(registration.divisionId));
    if (!profile || !division) continue;
    rows.push({
      userId: String(registration.userId),
      registrationId: String(registration._id),
      displayName: profile.displayName?.trim() || "Grappler",
      academy: (profile.academy?.trim() || profile.gym?.trim() || "").trim(),
      divisionId: String(registration.divisionId),
      divisionName: division.name,
      gender: division.gender ?? "",
      weightBand: division.weightBand ?? "",
      experienceLevel: division.experienceLevel ?? "",
    });
  }

  return rows.sort(
    (a, b) =>
      a.divisionName.localeCompare(b.divisionName) ||
      a.academy.localeCompare(b.academy) ||
      a.displayName.localeCompare(b.displayName)
  );
}

/** Set one grappler's academy (and gym mirror) so bracket seeding can treat teammates as the same gym. */
export async function adminSetGrapplerAcademy(
  actor: Actor,
  input: { userId: string; academy: string }
): Promise<{ userId: string; academy: string }> {
  assertAdmin(actor);
  requireObjectId(input.userId, "grappler");
  const academy = canonicalAcademy(input.academy);
  if (!academy) throw new ValidationError("Academy / gym name is required.");
  if (academy.length > 120) throw new ValidationError("Academy / gym name is too long.");

  await connectDB();
  const profile = await FighterProfile.findOne({ userId: input.userId });
  if (!profile) throw new NotFoundError("Grappler profile not found.");

  const before = { academy: profile.academy, gym: profile.gym };
  profile.academy = academy;
  profile.gym = academy;
  await profile.save();

  await writeAuditLog({
    actorId: actor.userId,
    action: "ADMIN_SET_GRAPPLER_ACADEMY",
    targetType: "FighterProfile",
    targetId: String(profile._id),
    before,
    after: { academy, gym: academy },
  });

  return { userId: String(profile.userId), academy };
}

/**
 * Rename an academy string across every confirmed registrant on this event who currently
 * uses that exact name (case-insensitive). Use after registration closes to merge
 * "FLOWING TIGER MMA" into "FLOWING TIGERS" before brackets.
 */
export async function adminRenameEventAcademy(
  actor: Actor,
  input: { eventId: string; fromAcademy: string; toAcademy: string }
): Promise<{ updated: number; academy: string }> {
  assertAdmin(actor);
  requireObjectId(input.eventId, "event");
  const fromAcademy = canonicalAcademy(input.fromAcademy);
  const toAcademy = canonicalAcademy(input.toAcademy);
  if (!fromAcademy) throw new ValidationError("Current gym name is required.");
  if (!toAcademy) throw new ValidationError("New gym name is required.");
  if (fromAcademy.toLowerCase() === toAcademy.toLowerCase() && fromAcademy !== toAcademy) {
    // Same letters different casing still counts as a rename.
  } else if (fromAcademy === toAcademy) {
    throw new ValidationError("New gym name must be different.");
  }
  if (toAcademy.length > 120) throw new ValidationError("New gym name is too long.");

  await connectDB();
  const event = await Event.findById(input.eventId).select("_id").lean();
  if (!event) throw new NotFoundError("Event not found.");

  const registrations = await Registration.find({ eventId: input.eventId, status: "CONFIRMED" })
    .select("userId")
    .lean();
  const userIds = [...new Set(registrations.map((row) => String(row.userId)))];
  if (userIds.length === 0) return { updated: 0, academy: toAcademy };

  const profiles = await FighterProfile.find({ userId: { $in: userIds } });
  const fromKey = fromAcademy.toLowerCase();
  let updated = 0;
  for (const profile of profiles) {
    const current = (profile.academy?.trim() || profile.gym?.trim() || "").replace(/\s+/g, " ");
    if (current.toLowerCase() !== fromKey) continue;
    profile.academy = toAcademy;
    profile.gym = toAcademy;
    await profile.save();
    updated += 1;
  }

  await writeAuditLog({
    actorId: actor.userId,
    action: "ADMIN_RENAME_EVENT_ACADEMY",
    targetType: "Event",
    targetId: input.eventId,
    after: { fromAcademy, toAcademy, updated },
  });

  return { updated, academy: toAcademy };
}
