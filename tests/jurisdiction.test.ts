import { describe, it, expect } from "vitest";
import { pointInPolygon } from "@/lib/jurisdiction/point-in-polygon";
import { decideJurisdiction, type ZoneBoundaryCandidate } from "@/lib/jurisdiction/decide";

// A simple square, lng/lat order as GeoJSON requires: roughly
// 90.40-90.42 E, 23.75-23.77 N.
const SQUARE_A: GeoJSON.Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [90.4, 23.75],
      [90.42, 23.75],
      [90.42, 23.77],
      [90.4, 23.77],
      [90.4, 23.75],
    ],
  ],
};

// A square that overlaps the eastern half of SQUARE_A.
const SQUARE_B_OVERLAPPING: GeoJSON.Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [90.41, 23.75],
      [90.43, 23.75],
      [90.43, 23.77],
      [90.41, 23.77],
      [90.41, 23.75],
    ],
  ],
};

// Far away, never overlaps A or B.
const SQUARE_C_FAR: GeoJSON.Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [91.0, 24.0],
      [91.02, 24.0],
      [91.02, 24.02],
      [91.0, 24.02],
      [91.0, 24.0],
    ],
  ],
};

const SQUARE_WITH_HOLE: GeoJSON.Polygon = {
  type: "Polygon",
  coordinates: [
    // exterior ring
    [
      [90.4, 23.75],
      [90.42, 23.75],
      [90.42, 23.77],
      [90.4, 23.77],
      [90.4, 23.75],
    ],
    // interior hole, centered inside the exterior ring
    [
      [90.405, 23.755],
      [90.415, 23.755],
      [90.415, 23.765],
      [90.405, 23.765],
      [90.405, 23.755],
    ],
  ],
};

describe("pointInPolygon", () => {
  it("is true for a point inside a simple polygon", () => {
    expect(pointInPolygon(23.76, 90.41, SQUARE_A)).toBe(true);
  });

  it("is false for a point outside a simple polygon", () => {
    expect(pointInPolygon(24.0, 91.5, SQUARE_A)).toBe(false);
  });

  it("excludes points inside a hole", () => {
    expect(pointInPolygon(23.76, 90.41, SQUARE_WITH_HOLE)).toBe(false); // inside the hole
    expect(pointInPolygon(23.751, 90.401, SQUARE_WITH_HOLE)).toBe(true); // inside the ring, outside the hole
  });

  it("matches a MultiPolygon if the point is inside any constituent polygon", () => {
    const multi: GeoJSON.MultiPolygon = {
      type: "MultiPolygon",
      coordinates: [SQUARE_A.coordinates, SQUARE_C_FAR.coordinates],
    };
    expect(pointInPolygon(23.76, 90.41, multi)).toBe(true);
    expect(pointInPolygon(24.01, 91.01, multi)).toBe(true);
    expect(pointInPolygon(0, 0, multi)).toBe(false);
  });
});

function candidate(id: string, zoneId: string, divisionId: string, geojson: GeoJSON.Polygon): ZoneBoundaryCandidate {
  return { boundaryId: id, zoneId, divisionId, geojson };
}

describe("decideJurisdiction", () => {
  const candidates: ZoneBoundaryCandidate[] = [candidate("b1", "zone-a", "division-a", SQUARE_A)];

  it("sends missing latitude/longitude to manual review", () => {
    const decision = decideJurisdiction({ latitude: null, longitude: null }, candidates);
    expect(decision.status).toBe("manual_review");
    expect(decision.reviewReason).toBe("missing_gps");
  });

  it("sends out-of-range coordinates to manual review", () => {
    const decision = decideJurisdiction({ latitude: 999, longitude: 90.41 }, candidates);
    expect(decision.status).toBe("manual_review");
    expect(decision.reviewReason).toBe("invalid_gps");
  });

  it("sends a present but too-coarse accuracy to manual review", () => {
    const decision = decideJurisdiction({ latitude: 23.76, longitude: 90.41, accuracyMeters: 5000 }, candidates);
    expect(decision.status).toBe("manual_review");
    expect(decision.reviewReason).toBe("invalid_gps");
  });

  it("does not treat a missing accuracy value as invalid", () => {
    const decision = decideJurisdiction({ latitude: 23.76, longitude: 90.41 }, candidates);
    expect(decision.status).toBe("assigned");
  });

  it("auto-assigns when exactly one verified boundary matches", () => {
    const decision = decideJurisdiction({ latitude: 23.76, longitude: 90.41 }, candidates);
    expect(decision).toEqual({
      status: "assigned",
      method: "auto",
      zoneId: "zone-a",
      divisionId: "division-a",
      matchedBoundaryId: "b1",
      reviewReason: null,
    });
  });

  it("sends zero matches to manual review", () => {
    const decision = decideJurisdiction({ latitude: 0, longitude: 0 }, candidates);
    expect(decision.status).toBe("manual_review");
    expect(decision.reviewReason).toBe("no_matching_zone");
  });

  it("sends overlapping matches to manual review rather than guessing", () => {
    const overlapping = [...candidates, candidate("b2", "zone-b", "division-a", SQUARE_B_OVERLAPPING)];
    // This point falls inside both SQUARE_A and SQUARE_B_OVERLAPPING.
    const decision = decideJurisdiction({ latitude: 23.76, longitude: 90.415 }, overlapping);
    expect(decision.status).toBe("manual_review");
    expect(decision.reviewReason).toBe("overlapping_zones");
  });

  it("ignores boundaries that aren't passed as candidates (caller excludes unverified/inactive ones)", () => {
    // SQUARE_C_FAR isn't in `candidates` at all — simulating an
    // unverified or inactive boundary the engine's loader never fetched.
    const decision = decideJurisdiction({ latitude: 24.01, longitude: 91.01 }, candidates);
    expect(decision.status).toBe("manual_review");
    expect(decision.reviewReason).toBe("no_matching_zone");
  });
});
