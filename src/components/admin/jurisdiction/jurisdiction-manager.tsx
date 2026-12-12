"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DivisionZoneManager } from "./division-zone-manager";
import { OfficerAssignmentManager } from "./officer-assignment-manager";
import { BoundaryManager } from "./boundary-manager";
import { ReviewQueue } from "./review-queue";
import type { TrafficDivision, TrafficZone, TrafficZoneBoundary } from "@/lib/types";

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

export function JurisdictionManager({
  divisions,
  zones,
  boundaries,
  officerZoneAssignments,
  divisionAssignments,
  zoneStaff,
  divisionAdmins,
  reviewQueue,
}: {
  divisions: TrafficDivision[];
  zones: TrafficZone[];
  boundaries: TrafficZoneBoundary[];
  officerZoneAssignments: ZoneAssignmentRow[];
  divisionAssignments: DivisionAssignmentRow[];
  zoneStaff: StaffOption[];
  divisionAdmins: StaffOption[];
  reviewQueue: ReviewQueueRow[];
}) {
  return (
    <Tabs defaultValue="structure">
      <TabsList>
        <TabsTrigger value="structure">Divisions & Zones</TabsTrigger>
        <TabsTrigger value="officers">Officer Assignments</TabsTrigger>
        <TabsTrigger value="boundaries">Boundaries</TabsTrigger>
        <TabsTrigger value="review">
          Review Queue{reviewQueue.length > 0 ? ` (${reviewQueue.length})` : ""}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="structure">
        <DivisionZoneManager divisions={divisions} zones={zones} />
      </TabsContent>

      <TabsContent value="officers">
        <OfficerAssignmentManager
          divisions={divisions}
          zones={zones}
          officerZoneAssignments={officerZoneAssignments}
          divisionAssignments={divisionAssignments}
          zoneStaff={zoneStaff}
          divisionAdmins={divisionAdmins}
        />
      </TabsContent>

      <TabsContent value="boundaries">
        <BoundaryManager zones={zones} boundaries={boundaries} />
      </TabsContent>

      <TabsContent value="review">
        <ReviewQueue entries={reviewQueue} divisions={divisions} zones={zones} />
      </TabsContent>
    </Tabs>
  );
}
