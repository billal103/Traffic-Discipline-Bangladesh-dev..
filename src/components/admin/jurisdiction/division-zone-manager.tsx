"use client";

import { useState, useTransition } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { upsertZone } from "@/app/admin/jurisdiction/actions";
import { DivisionControlRoomRow } from "./division-control-room-row";
import type { TrafficDivision, TrafficZone } from "@/lib/types";
import { Loader2, Plus } from "lucide-react";

const EMPTY_ZONE = {
  id: undefined as string | undefined,
  divisionId: "",
  slug: "",
  nameEn: "",
  nameBn: "",
  controlRoomName: "",
  controlRoomPhone: "",
  controlRoomAddress: "",
  isActive: true,
};

export function DivisionZoneManager({ divisions, zones }: { divisions: TrafficDivision[]; zones: TrafficZone[] }) {
  const [zoneForm, setZoneForm] = useState(EMPTY_ZONE);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submitZone() {
    setError(null);
    startTransition(async () => {
      const res = await upsertZone({
        id: zoneForm.id,
        divisionId: zoneForm.divisionId,
        slug: zoneForm.slug,
        nameEn: zoneForm.nameEn,
        nameBn: zoneForm.nameBn,
        controlRoomName: zoneForm.controlRoomName || undefined,
        controlRoomPhone: zoneForm.controlRoomPhone || undefined,
        controlRoomAddress: zoneForm.controlRoomAddress || undefined,
        isActive: zoneForm.isActive,
      });
      if (res.ok) {
        setZoneForm(EMPTY_ZONE);
        window.location.reload();
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Traffic Divisions</h2>
        <p className="text-sm text-muted-foreground">
          The 8 DMP traffic divisions are seeded by migration. Fill in each division&apos;s control-room contact
          as real information becomes available — nothing here is invented.
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Division</TableHead>
              <TableHead>Control room</TableHead>
              <TableHead>Zones</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {divisions.map((d) => (
              <DivisionControlRoomRow key={d.id} division={d} zoneCount={zones.filter((z) => z.division_id === d.id).length} />
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Traffic Zones</h2>
        <Card>
          <CardContent className="space-y-4 p-5">
            <p className="text-sm font-semibold">New zone</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Division</Label>
                <Select value={zoneForm.divisionId} onValueChange={(v) => setZoneForm({ ...zoneForm, divisionId: v })}>
                  <SelectTrigger><SelectValue placeholder="Choose a division" /></SelectTrigger>
                  <SelectContent>
                    {divisions.map((d) => <SelectItem key={d.id} value={d.id}>{d.name_en}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Slug</Label>
                <Input value={zoneForm.slug} onChange={(e) => setZoneForm({ ...zoneForm, slug: e.target.value })} placeholder="farmgate" />
              </div>
              <div className="space-y-1.5">
                <Label>Name (English)</Label>
                <Input value={zoneForm.nameEn} onChange={(e) => setZoneForm({ ...zoneForm, nameEn: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Name (Bangla)</Label>
                <Input className="font-bangla" value={zoneForm.nameBn} onChange={(e) => setZoneForm({ ...zoneForm, nameBn: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Control room / office name</Label>
                <Input value={zoneForm.controlRoomName} onChange={(e) => setZoneForm({ ...zoneForm, controlRoomName: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Control room phone</Label>
                <Input value={zoneForm.controlRoomPhone} onChange={(e) => setZoneForm({ ...zoneForm, controlRoomPhone: e.target.value })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Control room address</Label>
                <Input value={zoneForm.controlRoomAddress} onChange={(e) => setZoneForm({ ...zoneForm, controlRoomAddress: e.target.value })} />
              </div>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button onClick={submitZone} disabled={pending || !zoneForm.divisionId || !zoneForm.slug || !zoneForm.nameEn || !zoneForm.nameBn}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create zone
            </Button>
          </CardContent>
        </Card>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Zone</TableHead>
              <TableHead>Division</TableHead>
              <TableHead>Control room</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {zones.map((z) => (
              <TableRow key={z.id}>
                <TableCell>
                  <p className="font-medium">{z.name_en}</p>
                  <p className="font-bangla text-xs text-muted-foreground">{z.name_bn}</p>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {divisions.find((d) => d.id === z.division_id)?.name_en ?? "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{z.control_room_name || "Not yet on file"}</TableCell>
                <TableCell>
                  <Badge variant={z.is_active ? "success" : "secondary"}>{z.is_active ? "Active" : "Inactive"}</Badge>
                </TableCell>
              </TableRow>
            ))}
            {zones.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-sm text-muted-foreground">
                  No zones yet — create one above once you have a real sub-division to map.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
