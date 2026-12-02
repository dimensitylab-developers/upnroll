"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/session";
import { adminRenameEventAcademy, adminSetGrapplerAcademy } from "@/server/services/gymNormalizeService";
import { toAppError } from "@/server/http/errors";

export type GymNormalizeState = { error?: string; message?: string };

export async function setGrapplerAcademyAction(
  _prev: GymNormalizeState,
  formData: FormData
): Promise<GymNormalizeState> {
  const actor = await requireActor("ADMIN");
  const eventId = String(formData.get("eventId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const academy = String(formData.get("academy") ?? "");
  try {
    const result = await adminSetGrapplerAcademy(actor, { userId, academy });
    if (eventId) {
      revalidatePath(`/admin/events/${eventId}/gyms`);
      revalidatePath(`/admin/events/${eventId}/brackets`);
      revalidatePath("/rankings");
    }
    revalidatePath(`/admin/grapplers/${userId}`);
    return { message: `Saved gym as “${result.academy}”.` };
  } catch (err) {
    return { error: toAppError(err).message };
  }
}

export async function renameEventAcademyAction(
  _prev: GymNormalizeState,
  formData: FormData
): Promise<GymNormalizeState> {
  const actor = await requireActor("ADMIN");
  const eventId = String(formData.get("eventId") ?? "");
  const fromAcademy = String(formData.get("fromAcademy") ?? "");
  const toAcademy = String(formData.get("toAcademy") ?? "");
  try {
    const result = await adminRenameEventAcademy(actor, { eventId, fromAcademy, toAcademy });
    revalidatePath(`/admin/events/${eventId}/gyms`);
    revalidatePath(`/admin/events/${eventId}/brackets`);
    revalidatePath("/rankings");
    return {
      message:
        result.updated === 0
          ? `No confirmed grapplers still used “${fromAcademy}”.`
          : `Renamed ${result.updated} grappler${result.updated === 1 ? "" : "s"} to “${result.academy}”.`,
    };
  } catch (err) {
    return { error: toAppError(err).message };
  }
}
