"use client";

import { useState, useTransition } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  assignOfficerToZone,
  unassignOfficerFromZone,
  assignAdminToDivision,
  unassignAdminFromDivision,
} from "@/app/admin/jurisdiction/actions";
import type { TrafficDivision, TrafficZone } from "@/lib/types";
import { Loader2, Plus, X } from "lucide-react";

interface StaffOption {
  id: string;
  full_name: string | null;
  role: string;
}

interface ZoneAssignmentRow {
  id: string;
  officer_id: string;
  zone_id: string;
  is_supervisor: boolean;
  assigned_at: string;
  profiles: { full_name: string | null } | null;
}

interface DivisionAssignmentRow {
  id: string;
  admin_id: string;
  division_id: string;
  assigned_at: string;
  profiles: { full_name: string | null } | null;
}

export function OfficerAssignmentManager({
  divisions,
  zones,
  officerZoneAssignments,
  divisionAssignments,
  zoneStaff,
  divisionAdmins,
}: {
  divisions: TrafficDivision[];
  zones: TrafficZone[];
  officerZoneAssignments: ZoneAssignmentRow[];
  divisionAssignments: DivisionAssignmentRow[];
  zoneStaff: StaffOption[];
  divisionAdmins: StaffOption[];
}) {
  const [zoneId, setZoneId] = useState("");
  const [officerId, setOfficerId] = useState("");
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [divisionId, setDivisionId] = useState("");
  const [adminId, setAdminId] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function assignZone() {
    setError(null);
    startTransition(async () => {
      const res = await assignOfficerToZone({ officerId, zoneId, isSupervisor });
      if (res.ok) {
        setOfficerId("");
        setZoneId("");
        setIsSupervisor(false);
        window.location.reload();
      } else setError(res.error);
    });
  }

  function removeZoneAssignment(id: string) {
    startTransition(async () => {
      await unassignOfficerFromZone(id);
      window.location.reload();
    });
  }

  function assignDivision() {
    setError(null);
    startTransition(async () => {
      const res = await assignAdminToDivision({ adminId, divisionId });
      if (res.ok) {
        setAdminId("");
        setDivisionId("");
        window.location.reload();
      } else setError(res.error);
    });
  }

  function removeDivisionAssignment(id: string) {
    startTransition(async () => {
      await unassignAdminFromDivision(id);
      window.location.reload();
    });
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Officers → Zones</h2>
        <Card>
          <CardContent className="flex flex-wrap items-end gap-3 p-5">
            <div className="w-56 space-y-1.5">
              <Select value={officerId} onValueChange={setOfficerId}>
                <SelectTrigger><SelectValue placeholder="Officer / supervisor" /></SelectTrigger>
                <SelectContent>
                  {zoneStaff.map((o) => <SelectItem key={o.id} value={o.id}>{o.full_name ?? o.id.slice(0, 8)} ({o.role})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="w-56 space-y-1.5">
              <Select value={zoneId} onValueChange={setZoneId}>
                <SelectTrigger><SelectValue placeholder="Zone" /></SelectTrigger>
                <SelectContent>
                  {zones.map((z) => <SelectItem key={z.id} value={z.id}>{z.name_en}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isSupervisor} onChange={(e) => setIsSupervisor(e.target.checked)} />
              Supervisor
            </label>
            <Button onClick={assignZone} disabled={pending || !officerId || !zoneId}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Assign
            </Button>
          </CardContent>
        </Card>
        {error && <p className="text-sm text-destructive">{error}</p>}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Officer</TableHead>
              <TableHead>Zone</TableHead>
              <TableHead>Role</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {officerZoneAssignments.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="font-medium">{a.profiles?.full_name ?? a.officer_id.slice(0, 8)}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{zones.find((z) => z.id === a.zone_id)?.name_en ?? "—"}</TableCell>
                <TableCell>{a.is_supervisor ? <Badge variant="outline">Supervisor</Badge> : <Badge variant="secondary">Officer</Badge>}</TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="ghost" onClick={() => removeZoneAssignment(a.id)} disabled={pending}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {officerZoneAssignments.length === 0 && (
              <TableRow><TableCell colSpan={4} className="text-center text-sm text-muted-foreground">No zone assignments yet.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Division Administrators</h2>
        <Card>
          <CardContent className="flex flex-wrap items-end gap-3 p-5">
            <div className="w-56 space-y-1.5">
              <Select value={adminId} onValueChange={setAdminId}>
                <SelectTrigger><SelectValue placeholder="Division admin" /></SelectTrigger>
                <SelectContent>
                  {divisionAdmins.map((o) => <SelectItem key={o.id} value={o.id}>{o.full_name ?? o.id.slice(0, 8)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="w-56 space-y-1.5">
              <Select value={divisionId} onValueChange={setDivisionId}>
                <SelectTrigger><SelectValue placeholder="Division" /></SelectTrigger>
                <SelectContent>
                  {divisions.map((d) => <SelectItem key={d.id} value={d.id}>{d.name_en}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={assignDivision} disabled={pending || !adminId || !divisionId}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Assign
            </Button>
          </CardContent>
        </Card>
        <p className="text-xs text-muted-foreground">
          Grant the <code>division_admin</code> role first on the Officers page, then assign them to a division here.
        </p>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Administrator</TableHead>
              <TableHead>Division</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {divisionAssignments.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="font-medium">{a.profiles?.full_name ?? a.admin_id.slice(0, 8)}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{divisions.find((d) => d.id === a.division_id)?.name_en ?? "—"}</TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="ghost" onClick={() => removeDivisionAssignment(a.id)} disabled={pending}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {divisionAssignments.length === 0 && (
              <TableRow><TableCell colSpan={3} className="text-center text-sm text-muted-foreground">No division administrators assigned yet.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
