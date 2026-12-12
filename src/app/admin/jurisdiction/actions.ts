"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole, ADMIN_ROLES, AuthzError } from "@/lib/authz";
import type { UserRole } from "@/lib/types";
import { logAudit } from "@/lib/audit";
import { manuallyAssignJurisdiction } from "@/lib/jurisdiction/engine";

type ActionResult = { ok: true } | { ok: false; error: string };

// Division admins may manage zones/boundaries/officer assignments —
// scoped to their own division by the RLS policies in
// supabase/010_jurisdiction_rls.sql. Creating a *division* itself stays
// admin/super_admin only (see guardAdmin below).
const JURISDICTION_MANAGER_ROLES: UserRole[] = [...ADMIN_ROLES, "division_admin"];

async function guard(roles: UserRole[] = JURISDICTION_MANAGER_ROLES) {
  const supabase = await createClient();
  try {
    const auth = await requireRole(supabase, roles);
    return { supabase, auth, error: null };
  } catch (e) {
    return { supabase, auth: null, error: e instanceof AuthzError ? e.message : "Something went wrong." };
  }
}

function revalidateJurisdiction() {
  revalidatePath("/admin/jurisdiction");
}

// ─────────────────────────────────────────────────────────────────────
// Divisions
// ─────────────────────────────────────────────────────────────────────

const slugSchema = z.string().min(2).max(60).regex(/^[a-z0-9-]+$/, "lowercase letters, numbers, and hyphens only");

const divisionSchema = z.object({
  id: z.string().uuid().optional(),
  slug: slugSchema,
  nameEn: z.string().min(2).max(150),
  nameBn: z.string().min(2).max(150),
  controlRoomName: z.string().max(200).optional(),
  controlRoomPhone: z.string().max(40).optional(),
  controlRoomAddress: z.string().max(300).optional(),
  isActive: z.boolean().default(true),
});

export async function upsertDivision(input: z.infer<typeof divisionSchema>): Promise<ActionResult> {
  const parsed = divisionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid division." };

  // Only a global admin may create/edit a division itself.
  const { supabase, auth, error } = await guard(ADMIN_ROLES);
  if (!auth) return { ok: false, error: error! };

  const row = {
    slug: parsed.data.slug,
    name_en: parsed.data.nameEn,
    name_bn: parsed.data.nameBn,
    control_room_name: parsed.data.controlRoomName || null,
    control_room_phone: parsed.data.controlRoomPhone || null,
    control_room_address: parsed.data.controlRoomAddress || null,
    is_active: parsed.data.isActive,
  };

  const query = parsed.data.id
    ? supabase.from("traffic_divisions").update(row).eq("id", parsed.data.id)
    : supabase.from("traffic_divisions").insert(row);

  const { error: dbError } = await query;
  if (dbError) return { ok: false, error: dbError.message || "Couldn't save the division." };

  await logAudit(supabase, {
    actorId: auth.userId,
    action: parsed.data.id ? "traffic_division.update" : "traffic_division.create",
    entityType: "traffic_division",
    entityId: parsed.data.id ?? null,
    meta: { slug: parsed.data.slug },
  });

  revalidateJurisdiction();
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────
// Zones
// ─────────────────────────────────────────────────────────────────────

const zoneSchema = z.object({
  id: z.string().uuid().optional(),
  divisionId: z.string().uuid(),
  slug: slugSchema,
  nameEn: z.string().min(2).max(150),
  nameBn: z.string().min(2).max(150),
  controlRoomName: z.string().max(200).optional(),
  controlRoomPhone: z.string().max(40).optional(),
  controlRoomAddress: z.string().max(300).optional(),
  isActive: z.boolean().default(true),
});

export async function upsertZone(input: z.infer<typeof zoneSchema>): Promise<ActionResult> {
  const parsed = zoneSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid zone." };

  const { supabase, auth, error } = await guard();
  if (!auth) return { ok: false, error: error! };

  const row = {
    division_id: parsed.data.divisionId,
    slug: parsed.data.slug,
    name_en: parsed.data.nameEn,
    name_bn: parsed.data.nameBn,
    control_room_name: parsed.data.controlRoomName || null,
    control_room_phone: parsed.data.controlRoomPhone || null,
    control_room_address: parsed.data.controlRoomAddress || null,
    is_active: parsed.data.isActive,
  };

  const query = parsed.data.id
    ? supabase.from("traffic_zones").update(row).eq("id", parsed.data.id)
    : supabase.from("traffic_zones").insert(row);

  const { error: dbError } = await query;
  if (dbError) return { ok: false, error: dbError.message || "Couldn't save the zone (RLS denies this if it's outside your division)." };

  await logAudit(supabase, {
    actorId: auth.userId,
    action: parsed.data.id ? "traffic_zone.update" : "traffic_zone.create",
    entityType: "traffic_zone",
    entityId: parsed.data.id ?? null,
    meta: { slug: parsed.data.slug, division_id: parsed.data.divisionId },
  });

  revalidateJurisdiction();
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────
// Officer ↔ zone / admin ↔ division assignments
// ─────────────────────────────────────────────────────────────────────

const zoneAssignSchema = z.object({
  officerId: z.string().uuid(),
  zoneId: z.string().uuid(),
  isSupervisor: z.boolean().default(false),
});

export async function assignOfficerToZone(input: z.infer<typeof zoneAssignSchema>): Promise<ActionResult> {
  const parsed = zoneAssignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };

  const { supabase, auth, error } = await guard();
  if (!auth) return { ok: false, error: error! };

  const { error: dbError } = await supabase.from("officer_zone_assignments").insert({
    officer_id: parsed.data.officerId,
    zone_id: parsed.data.zoneId,
    is_supervisor: parsed.data.isSupervisor,
    assigned_by: auth.userId,
  });
  if (dbError) return { ok: false, error: dbError.message || "Couldn't assign this officer." };

  await logAudit(supabase, {
    actorId: auth.userId,
    action: "officer_zone_assignment.create",
    entityType: "officer_zone_assignment",
    meta: { officer_id: parsed.data.officerId, zone_id: parsed.data.zoneId, is_supervisor: parsed.data.isSupervisor },
  });

  revalidateJurisdiction();
  return { ok: true };
}

export async function unassignOfficerFromZone(assignmentId: string): Promise<ActionResult> {
  const idSchema = z.string().uuid();
  if (!idSchema.safeParse(assignmentId).success) return { ok: false, error: "Invalid request." };

  const { supabase, auth, error } = await guard();
  if (!auth) return { ok: false, error: error! };

  const { error: dbError } = await supabase
    .from("officer_zone_assignments")
    .update({ is_active: false })
    .eq("id", assignmentId);
  if (dbError) return { ok: false, error: "Couldn't remove this assignment." };

  await logAudit(supabase, {
    actorId: auth.userId,
    action: "officer_zone_assignment.deactivate",
    entityType: "officer_zone_assignment",
    entityId: assignmentId,
  });

  revalidateJurisdiction();
  return { ok: true };
}

const divisionAssignSchema = z.object({ adminId: z.string().uuid(), divisionId: z.string().uuid() });

export async function assignAdminToDivision(input: z.infer<typeof divisionAssignSchema>): Promise<ActionResult> {
  const parsed = divisionAssignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };

  // Only a global admin may hand out division-level authority.
  const { supabase, auth, error } = await guard(ADMIN_ROLES);
  if (!auth) return { ok: false, error: error! };

  const { error: dbError } = await supabase.from("officer_division_assignments").insert({
    admin_id: parsed.data.adminId,
    division_id: parsed.data.divisionId,
    assigned_by: auth.userId,
  });
  if (dbError) return { ok: false, error: dbError.message || "Couldn't assign this division administrator." };

  await logAudit(supabase, {
    actorId: auth.userId,
    action: "officer_division_assignment.create",
    entityType: "officer_division_assignment",
    meta: { admin_id: parsed.data.adminId, division_id: parsed.data.divisionId },
  });

  revalidateJurisdiction();
  return { ok: true };
}

export async function unassignAdminFromDivision(assignmentId: string): Promise<ActionResult> {
  const idSchema = z.string().uuid();
  if (!idSchema.safeParse(assignmentId).success) return { ok: false, error: "Invalid request." };

  const { supabase, auth, error } = await guard(ADMIN_ROLES);
  if (!auth) return { ok: false, error: error! };

  const { error: dbError } = await supabase
    .from("officer_division_assignments")
    .update({ is_active: false })
    .eq("id", assignmentId);
  if (dbError) return { ok: false, error: "Couldn't remove this assignment." };

  await logAudit(supabase, {
    actorId: auth.userId,
    action: "officer_division_assignment.deactivate",
    entityType: "officer_division_assignment",
    entityId: assignmentId,
  });

  revalidateJurisdiction();
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────
// Boundaries — submit (unverified), approve + activate (admin only)
// ─────────────────────────────────────────────────────────────────────

const geoJsonGeometrySchema = z
  .object({
    type: z.enum(["Polygon", "MultiPolygon"]),
    coordinates: z.array(z.any()),
  })
  .passthrough();

const boundarySchema = z.object({
  zoneId: z.string().uuid(),
  geojson: z.string().min(2), // raw JSON text from the textarea/file upload
  source: z.string().max(300).optional(),
});

// Bangladesh's rough bounding box — a sanity check against obviously
// wrong coordinates (swapped lat/lng, a different country entirely),
// not a precision check.
const BD_BBOX = { minLng: 88, maxLng: 93, minLat: 20, maxLat: 27 };

function validateGeometry(geometry: unknown): { ok: true; value: GeoJSON.Polygon | GeoJSON.MultiPolygon } | { ok: false; error: string } {
  const parsed = geoJsonGeometrySchema.safeParse(geometry);
  if (!parsed.success) return { ok: false, error: "Not a valid GeoJSON Polygon or MultiPolygon." };

  const polygons: number[][][][] = parsed.data.type === "Polygon" ? [parsed.data.coordinates as number[][][]] : (parsed.data.coordinates as number[][][][]);

  for (const rings of polygons) {
    for (const ring of rings) {
      if (!Array.isArray(ring) || ring.length < 4) {
        return { ok: false, error: "Each ring needs at least 4 points and must be closed." };
      }
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        return { ok: false, error: "Each ring must be closed (first and last point identical)." };
      }
      for (const [lng, lat] of ring) {
        if (typeof lng !== "number" || typeof lat !== "number" || lng < -180 || lng > 180 || lat < -90 || lat > 90) {
          return { ok: false, error: "Coordinates must be valid [longitude, latitude] pairs." };
        }
        if (lng < BD_BBOX.minLng || lng > BD_BBOX.maxLng || lat < BD_BBOX.minLat || lat > BD_BBOX.maxLat) {
          return { ok: false, error: "Coordinates fall outside Bangladesh's bounding box — check for a lat/lng swap." };
        }
      }
    }
  }

  return { ok: true, value: parsed.data as GeoJSON.Polygon | GeoJSON.MultiPolygon };
}

export async function submitBoundary(input: z.infer<typeof boundarySchema>): Promise<ActionResult> {
  const parsed = boundarySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };

  let geometry: unknown;
  try {
    geometry = JSON.parse(parsed.data.geojson);
  } catch {
    return { ok: false, error: "That isn't valid JSON." };
  }

  const validated = validateGeometry(geometry);
  if (!validated.ok) return { ok: false, error: validated.error };

  const { supabase, auth, error } = await guard();
  if (!auth) return { ok: false, error: error! };

  const { data: existing } = await supabase
    .from("traffic_zone_boundaries")
    .select("version")
    .eq("zone_id", parsed.data.zoneId)
    .order("version", { ascending: false })
    .limit(1);
  const nextVersion = (existing?.[0]?.version ?? 0) + 1;

  const { error: dbError } = await supabase.from("traffic_zone_boundaries").insert({
    zone_id: parsed.data.zoneId,
    version: nextVersion,
    geojson: validated.value,
    source: parsed.data.source || null,
    created_by: auth.userId,
  });
  if (dbError) return { ok: false, error: dbError.message || "Couldn't save this boundary." };

  await logAudit(supabase, {
    actorId: auth.userId,
    action: "traffic_zone_boundary.submit",
    entityType: "traffic_zone_boundary",
    meta: { zone_id: parsed.data.zoneId, version: nextVersion },
  });

  revalidateJurisdiction();
  return { ok: true };
}

const activateBoundarySchema = z.object({ boundaryId: z.string().uuid(), zoneId: z.string().uuid() });

export async function approveAndActivateBoundary(input: z.infer<typeof activateBoundarySchema>): Promise<ActionResult> {
  const parsed = activateBoundarySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };

  // Only an admin/super_admin may approve+activate — the spec is explicit
  // that automatic routing must not go live on anything less.
  const { supabase, auth, error } = await guard(ADMIN_ROLES);
  if (!auth) return { ok: false, error: error! };

  const now = new Date().toISOString();

  const { error: deactivateError } = await supabase
    .from("traffic_zone_boundaries")
    .update({ is_active: false, effective_to: now })
    .eq("zone_id", parsed.data.zoneId)
    .eq("is_active", true);
  if (deactivateError) return { ok: false, error: "Couldn't deactivate the previous boundary." };

  const { error: activateError } = await supabase
    .from("traffic_zone_boundaries")
    .update({ is_verified: true, is_active: true, verified_by: auth.userId, verified_at: now, effective_from: now })
    .eq("id", parsed.data.boundaryId);
  if (activateError) return { ok: false, error: "Couldn't activate this boundary." };

  await logAudit(supabase, {
    actorId: auth.userId,
    action: "traffic_zone_boundary.activate",
    entityType: "traffic_zone_boundary",
    entityId: parsed.data.boundaryId,
    meta: { zone_id: parsed.data.zoneId },
  });

  revalidateJurisdiction();
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────
// Manual Review Queue — resolve an unassigned report by hand
// ─────────────────────────────────────────────────────────────────────

const manualAssignSchema = z.object({
  reportId: z.string().uuid(),
  zoneId: z.string().uuid(),
  divisionId: z.string().uuid(),
});

export async function manuallyResolveReviewQueueEntry(input: z.infer<typeof manualAssignSchema>): Promise<ActionResult> {
  const parsed = manualAssignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };

  const { supabase, auth, error } = await guard();
  if (!auth) return { ok: false, error: error! };

  const result = await manuallyAssignJurisdiction(supabase, {
    reportId: parsed.data.reportId,
    zoneId: parsed.data.zoneId,
    divisionId: parsed.data.divisionId,
    assignedBy: auth.userId,
  });
  if (!result.ok) return result;

  await logAudit(supabase, {
    actorId: auth.userId,
    action: "report_jurisdiction_assignment.manual_resolve",
    entityType: "report_jurisdiction_assignment",
    entityId: parsed.data.reportId,
    meta: { zone_id: parsed.data.zoneId, division_id: parsed.data.divisionId },
  });

  revalidateJurisdiction();
  revalidatePath("/officer");
  return { ok: true };
}
