"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const DHAKA_CENTER: [number, number] = [23.8103, 90.4125];

/**
 * Small Leaflet preview for a single zone boundary being reviewed in
 * the admin jurisdiction UI — same raw-Leaflet + OSM-tile pattern as
 * leaflet-map.tsx/public-map.tsx, kept consistent rather than pulling
 * in react-leaflet.
 */
export default function BoundaryPreviewMap({
  geometry,
  className,
}: {
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center: DHAKA_CENTER, zoom: 11, scrollWheelZoom: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (layerRef.current) {
      layerRef.current.remove();
      layerRef.current = null;
    }
    if (!geometry) return;

    const layer = L.geoJSON(geometry as GeoJSON.Geometry, {
      style: { color: "#006A4E", weight: 2, fillOpacity: 0.15 },
    }).addTo(map);
    layerRef.current = layer;

    const bounds = layer.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [20, 20] });
  }, [geometry]);

  return <div ref={containerRef} className={className} />;
}
