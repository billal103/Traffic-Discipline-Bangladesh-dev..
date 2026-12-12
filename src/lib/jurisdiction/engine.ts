import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decideJurisdiction, type JurisdictionDecision, type ZoneBoundaryCandidate } from "./decide";
import { notifyJurisdictionAssignment } from "@/lib/notifications/dispatcher";

export { decideJurisdiction, type JurisdictionDecision, type ZoneBoundaryCandidate };

/**
 * I/O wrapper: loads the currently routable boundaries, runs
 * decideJurisdiction, and persists the result via the
 * assign_report_jurisdiction RPC (SECURITY DEFINER — works from an
 * anonymous reporter's own session, same as create_report). Fans a
 * notification out to the matched zone's officers on a successful
 * auto-assignment; an unresolved report is surfaced via the Manual
 * Review Queue page instead of a push notification, same as the
 * existing spam-flag review queue.
 *
 * Never throws — a failure here must never block report submission,
 * mirroring notifyReportStatusChange's posture.
 */
export async function assignJurisdiction(
  supabase: SupabaseClient,
  params: { reportId: string; latitude: number | null; longitude: number | null; accuracyMeters?: number | null }
): Promise<JurisdictionDecision | null> {
  try {
    const { data: boundaries, error } = await supabase
      .from("traffic_zone_boundaries")
      .select("id, zone_id, geojson, zone:traffic_zones!inner(division_id)")
      .eq("is_active", true)
      .eq("is_verified", true);

    if (error) {
      console.error("assignJurisdiction: failed to load boundaries", error);
      return null;
    }

    const candidates: ZoneBoundaryCandidate[] = (boundaries ?? []).map((b: any) => ({
      boundaryId: b.id,
      zoneId: b.zone_id,
      divisionId: b.zone.division_id,
      geojson: b.geojson,
    }));

    const decision = decideJurisdiction(
      { latitude: params.latitude, longitude: params.longitude, accuracyMeters: params.accuracyMeters },
      candidates
    );

    const { error: rpcError } = await supabase.rpc("assign_report_jurisdiction", {
      p_report_id: params.reportId,
      p_division_id: decision.divisionId,
      p_zone_id: decision.zoneId,
      p_method: decision.method,
      p_matched_boundary_id: decision.matchedBoundaryId,
      p_status: decision.status,
      p_review_reason: decision.reviewReason,
      p_assigned_by: null,
      p_reason:
        decision.status === "assigned"
          ? "Automatic GPS-based jurisdiction match"
          : `Manual review required: ${decision.reviewReason}`,
    });

    if (rpcError) {
      console.error("assignJurisdiction: assign_report_jurisdiction RPC failed", rpcError);
      return null;
    }

    if (decision.status === "assigned" && decision.zoneId) {
      await notifyJurisdictionAssignment({
        reportId: params.reportId,
        zoneId: decision.zoneId,
        divisionId: decision.divisionId,
        isManualReview: false,
      }).catch((e) => console.error("assignJurisdiction: notification dispatch failed", e));
    }

    return decision;
  } catch (err) {
    console.error("assignJurisdiction failed", err);
    return null;
  }
}

/**
 * Used by the admin Manual Review Queue to resolve a report by hand —
 * same write path as the automatic engine, with method: 'manual'. The
 * caller (a server action) is responsible for the requireRole(ADMIN_ROLES)
 * check; this function performs no authorization of its own, same
 * posture as other RPC-calling helpers in this codebase.
 */
export async function manuallyAssignJurisdiction(
  supabase: SupabaseClient,
  params: { reportId: string; zoneId: string; divisionId: string; assignedBy: string; reason?: string }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase.rpc("assign_report_jurisdiction", {
    p_report_id: params.reportId,
    p_division_id: params.divisionId,
    p_zone_id: params.zoneId,
    p_method: "manual",
    p_matched_boundary_id: null,
    p_status: "assigned",
    p_review_reason: null,
    p_assigned_by: params.assignedBy,
    p_reason: params.reason ?? "Manually assigned by an administrator",
  });

  if (error) {
    console.error("manuallyAssignJurisdiction failed", error);
    return { ok: false, error: "Couldn't assign this report to a zone." };
  }

  await notifyJurisdictionAssignment({
    reportId: params.reportId,
    zoneId: params.zoneId,
    divisionId: params.divisionId,
    isManualReview: false,
  }).catch((e) => console.error("manuallyAssignJurisdiction: notification dispatch failed", e));

  return { ok: true };
}
