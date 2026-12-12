"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { manuallyResolveReviewQueueEntry } from "@/app/admin/jurisdiction/actions";
import { ASSIGNMENT_REVIEW_REASON_LABEL, type AssignmentReviewReason, type TrafficDivision, type TrafficZone } from "@/lib/types";
import { Loader2, Check } from "lucide-react";

interface ReviewQueueRow {
  id: string;
  report_id: string;
  status: string;
  review_reason: string | null;
  created_at: string;
  reports: {
    report_code: string;
    location_label: string | null;
    district: string | null;
    created_at: string;
    violation_categories: { name_en: string } | null;
  } | null;
}

function ResolveRow({ entry, zones, divisions }: { entry: ReviewQueueRow; zones: TrafficZone[]; divisions: TrafficDivision[] }) {
  const [zoneId, setZoneId] = useState("");
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const zone = zones.find((z) => z.id === zoneId);

  function resolve() {
    if (!zone) return;
    setError(null);
    startTransition(async () => {
      const res = await manuallyResolveReviewQueueEntry({ reportId: entry.report_id, zoneId: zone.id, divisionId: zone.division_id });
      if (res.ok) setDone(true);
      else setError(res.error);
    });
  }

  if (done) return <span className="flex items-center gap-1 text-sm text-success"><Check className="h-4 w-4" /> Assigned</span>;

  return (
    <div className="flex items-center gap-2">
      <Select value={zoneId} onValueChange={setZoneId}>
        <SelectTrigger className="h-8 w-48 text-xs"><SelectValue placeholder="Assign to zone" /></SelectTrigger>
        <SelectContent>
          {zones.map((z) => (
            <SelectItem key={z.id} value={z.id}>
              {z.name_en} ({divisions.find((d) => d.id === z.division_id)?.name_en ?? "—"})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button size="sm" onClick={resolve} disabled={!zoneId || pending}>
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Assign"}
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}

export function ReviewQueue({ entries, zones, divisions }: { entries: ReviewQueueRow[]; zones: TrafficZone[]; divisions: TrafficDivision[] }) {
  if (entries.length === 0) {
    return <p className="rounded-lg border p-8 text-center text-sm text-muted-foreground">Nothing waiting — every report has a zone.</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Reports the jurisdiction engine couldn&apos;t route automatically — no verified zone boundary exists yet
        for most locations, so this queue is expected to carry most new reports until boundaries are verified.
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Report</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Location</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Filed</TableHead>
            <TableHead>Resolve</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((e) => (
            <TableRow key={e.id}>
              <TableCell>
                <Link href={`/officer/reports/${e.report_id}`} className="font-medium text-primary hover:underline">
                  {e.reports?.report_code ?? e.report_id.slice(0, 8)}
                </Link>
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">{e.reports?.violation_categories?.name_en ?? "—"}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{e.reports?.location_label ?? e.reports?.district ?? "—"}</TableCell>
              <TableCell>
                <Badge variant="outline">
                  {ASSIGNMENT_REVIEW_REASON_LABEL[e.review_reason as AssignmentReviewReason] ?? e.review_reason ?? "Unknown"}
                </Badge>
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">{new Date(e.created_at).toLocaleDateString()}</TableCell>
              <TableCell><ResolveRow entry={e} zones={zones} divisions={divisions} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
