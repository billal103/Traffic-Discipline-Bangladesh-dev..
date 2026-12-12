"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableCell, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { upsertDivision } from "@/app/admin/jurisdiction/actions";
import type { TrafficDivision } from "@/lib/types";
import { Loader2 } from "lucide-react";

export function DivisionControlRoomRow({ division, zoneCount }: { division: TrafficDivision; zoneCount: number }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(division.control_room_name ?? "");
  const [phone, setPhone] = useState(division.control_room_phone ?? "");
  const [address, setAddress] = useState(division.control_room_address ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await upsertDivision({
        id: division.id,
        slug: division.slug,
        nameEn: division.name_en,
        nameBn: division.name_bn,
        controlRoomName: name || undefined,
        controlRoomPhone: phone || undefined,
        controlRoomAddress: address || undefined,
        isActive: division.is_active,
      });
      if (res.ok) setEditing(false);
      else setError(res.error);
    });
  }

  if (editing) {
    return (
      <TableRow>
        <TableCell colSpan={4}>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs">{division.name_en} — control room name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Phone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Address</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
          </div>
          {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={save} disabled={pending}>
              {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </TableCell>
      </TableRow>
    );
  }

  return (
    <TableRow>
      <TableCell>
        <p className="font-medium">{division.name_en}</p>
        <p className="font-bangla text-xs text-muted-foreground">{division.name_bn}</p>
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">
        {division.control_room_name || division.control_room_phone ? (
          <>
            {division.control_room_name}
            {division.control_room_phone ? ` · ${division.control_room_phone}` : ""}
          </>
        ) : (
          "Not yet on file"
        )}
        <Button size="sm" variant="ghost" className="ml-2 h-6 px-2 text-xs" onClick={() => setEditing(true)}>Edit</Button>
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">{zoneCount}</TableCell>
      <TableCell>
        <Badge variant={division.is_active ? "success" : "secondary"}>{division.is_active ? "Active" : "Inactive"}</Badge>
      </TableCell>
    </TableRow>
  );
}
