// Pure decision logic — deliberately has NO "server-only" import and no
// I/O, unlike engine.ts, so it can be unit-tested directly with vitest
// (this repo's test setup has no live-DB harness; see tests/jurisdiction.test.ts).

import { pointInPolygon } from "./point-in-polygon";
import type { AssignmentMethod, AssignmentReviewReason, AssignmentStatus } from "@/lib/types";

// Reports with a reported GPS accuracy worse than this are sent to
// manual review rather than trusted for automatic point-in-polygon
// matching. Absence of an accuracy value is NOT treated as missing GPS.
const MAX_ACCURACY_METERS = 500;

export interface ZoneBoundaryCandidate {
  boundaryId: string;
  zoneId: string;
  divisionId: string;
  geojson: GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

export interface JurisdictionDecision {
  status: AssignmentStatus;
  method: AssignmentMethod;
  zoneId: string | null;
  divisionId: string | null;
  matchedBoundaryId: string | null;
  reviewReason: AssignmentReviewReason | null;
}

function manualReview(reason: AssignmentReviewReason): JurisdictionDecision {
  return { status: "manual_review", method: "auto", zoneId: null, divisionId: null, matchedBoundaryId: null, reviewReason: reason };
}

/**
 * Given a point and the set of currently routable (active + verified)
 * zone boundaries, decide where a report should land (spec §6):
 *   - missing lat/lng -> manual review ('missing_gps')
 *   - out-of-range lat/lng, or accuracy present and too coarse -> manual review ('invalid_gps')
 *   - zero matching boundaries -> manual review ('no_matching_zone')
 *   - exactly one matching boundary -> auto-assigned
 *   - more than one matching boundary -> manual review ('overlapping_zones')
 */
export function decideJurisdiction(
  params: { latitude: number | null; longitude: number | null; accuracyMeters?: number | null },
  candidates: ZoneBoundaryCandidate[]
): JurisdictionDecision {
  const { latitude, longitude, accuracyMeters } = params;

  if (latitude == null || longitude == null) {
    return manualReview("missing_gps");
  }

  const validLat = latitude >= -90 && latitude <= 90;
  const validLng = longitude >= -180 && longitude <= 180;
  const accuracyOk = accuracyMeters == null || accuracyMeters <= MAX_ACCURACY_METERS;
  if (!validLat || !validLng || !accuracyOk) {
    return manualReview("invalid_gps");
  }

  const matches = candidates.filter((c) => pointInPolygon(latitude, longitude, c.geojson));

  if (matches.length === 0) return manualReview("no_matching_zone");
  if (matches.length > 1) return manualReview("overlapping_zones");

  const match = matches[0];
  return {
    status: "assigned",
    method: "auto",
    zoneId: match.zoneId,
    divisionId: match.divisionId,
    matchedBoundaryId: match.boundaryId,
    reviewReason: null,
  };
}
