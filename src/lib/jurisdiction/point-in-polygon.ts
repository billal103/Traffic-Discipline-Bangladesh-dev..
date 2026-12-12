/**
 * Pure geometry — no I/O, fully unit-testable. Ray-casting point-in-
 * polygon test over a GeoJSON Polygon or MultiPolygon, with hole
 * support (a Polygon's rings after the first are interior holes, per
 * the GeoJSON spec).
 *
 * Coordinates throughout are [longitude, latitude], per GeoJSON —
 * callers pass (lat, lng) in the conventional order and this module
 * does the flip internally.
 */

type Ring = [number, number][];

function isInRing(lat: number, lng: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects =
      yi !== yj &&
      ((lat >= Math.min(yi, yj) && lat < Math.max(yi, yj))) &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function isInPolygonRings(lat: number, lng: number, rings: Ring[]): boolean {
  if (rings.length === 0) return false;
  // First ring is the exterior boundary; any further rings are holes.
  if (!isInRing(lat, lng, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (isInRing(lat, lng, rings[i])) return false; // inside a hole = outside the polygon
  }
  return true;
}

export function pointInPolygon(
  lat: number,
  lng: number,
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon
): boolean {
  if (geometry.type === "Polygon") {
    return isInPolygonRings(lat, lng, geometry.coordinates as Ring[]);
  }
  // MultiPolygon: inside if inside ANY of its constituent polygons.
  return geometry.coordinates.some((polygonRings) => isInPolygonRings(lat, lng, polygonRings as Ring[]));
}
