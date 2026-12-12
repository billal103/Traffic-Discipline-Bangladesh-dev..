"use client";

import dynamic from "next/dynamic";
import { useMemo, useState, useTransition } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { submitBoundary, approveAndActivateBoundary } from "@/app/admin/jurisdiction/actions";
import type { TrafficZone, TrafficZoneBoundary } from "@/lib/types";
import { Loader2, Upload, Check } from "lucide-react";

const BoundaryPreviewMap = dynamic(() => import("@/components/map/boundary-preview-map"), {
  ssr: false,
  loading: () => <div className="flex h-72 items-center justify-center rounded-lg border bg-muted text-sm text-muted-foreground">Loading map…</div>,
});

export function BoundaryManager({ zones, boundaries }: { zones: TrafficZone[]; boundaries: TrafficZoneBoundary[] }) {
  const [zoneId, setZoneId] = useState("");
  const [geojsonText, setGeojsonText] = useState("");
  const [source, setSource] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [previewBoundary, setPreviewBoundary] = useState<TrafficZoneBoundary | null>(null);

  const previewGeometry = useMemo(() => {
    if (previewBoundary) return previewBoundary.geojson;
    if (!geojsonText.trim()) return null;
    try {
      return JSON.parse(geojsonText);
    } catch {
      return null;
    }
  }, [geojsonText, previewBoundary]);

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await submitBoundary({ zoneId, geojson: geojsonText, source: source || undefined });
      if (res.ok) {
        setGeojsonText("");
        setSource("");
        window.location.reload();
      } else setError(res.error);
    });
  }

  function activate(boundary: TrafficZoneBoundary) {
    startTransition(async () => {
      const res = await approveAndActivateBoundary({ boundaryId: boundary.id, zoneId: boundary.zone_id });
      if (!res.ok) setError(res.error);
      else window.location.reload();
    });
  }

  async function onFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setGeojsonText(text);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-4 p-5">
            <p className="text-sm font-semibold">Submit a zone boundary</p>
            <p className="text-xs text-muted-foreground">
              Paste or upload a GeoJSON Polygon/MultiPolygon <strong>geometry</strong> (not a Feature). It's saved
              as unverified until an admin approves and activates it below — until then it's never used for
              automatic routing.
            </p>
            <div className="space-y-1.5">
              <Label>Zone</Label>
              <Select value={zoneId} onValueChange={setZoneId}>
                <SelectTrigger><SelectValue placeholder="Choose a zone" /></SelectTrigger>
                <SelectContent>
                  {zones.map((z) => <SelectItem key={z.id} value={z.id}>{z.name_en}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Source</Label>
              <Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="e.g. DMP official handover, 2026-03" />
            </div>
            <div className="space-y-1.5">
              <Label>GeoJSON geometry</Label>
              <Input type="file" accept=".json,.geojson,application/json" onChange={onFileUpload} />
              <Textarea
                rows={8}
                className="font-mono text-xs"
                value={geojsonText}
                onChange={(e) => setGeojsonText(e.target.value)}
                placeholder='{"type":"Polygon","coordinates":[[[90.40,23.75],[90.42,23.75],[90.42,23.77],[90.40,23.77],[90.40,23.75]]]}'
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button onClick={submit} disabled={pending || !zoneId || !geojsonText.trim()}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Submit for review
            </Button>
          </CardContent>
        </Card>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Zone</TableHead>
              <TableHead>Version</TableHead>
              <TableHead>Status</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {boundaries.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="text-sm">{zones.find((z) => z.id === b.zone_id)?.name_en ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">v{b.version}</TableCell>
                <TableCell>
                  {b.is_active && b.is_verified ? (
                    <Badge variant="success">Active & verified</Badge>
                  ) : b.is_verified ? (
                    <Badge variant="secondary">Verified (superseded)</Badge>
                  ) : (
                    <Badge variant="outline">Unverified</Badge>
                  )}
                </TableCell>
                <TableCell className="space-x-2 text-right">
                  <Button size="sm" variant="ghost" onClick={() => setPreviewBoundary(b)}>Preview</Button>
                  {!b.is_verified && (
                    <Button size="sm" onClick={() => activate(b)} disabled={pending}>
                      <Check className="h-3.5 w-3.5" /> Approve & activate
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {boundaries.length === 0 && (
              <TableRow><TableCell colSpan={4} className="text-center text-sm text-muted-foreground">No boundaries submitted yet.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-2">
        <Label>Preview</Label>
        <BoundaryPreviewMap geometry={previewGeometry} className="h-[32rem] w-full rounded-lg border" />
      </div>
    </div>
  );
}
