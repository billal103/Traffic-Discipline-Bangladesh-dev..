import { createClient } from "@/lib/supabase/server";
import { JurisdictionManager } from "@/components/admin/jurisdiction/jurisdiction-manager";

export const dynamic = "force-dynamic";

export default async function AdminJurisdictionPage() {
  const supabase = await createClient();

  const [
    { data: divisions },
    { data: zones },
    { data: boundaries },
    { data: officerZoneAssignments },
    { data: divisionAssignments },
    { data: zoneStaff },
    { data: divisionAdmins },
    { data: reviewQueue },
  ] = await Promise.all([
    supabase.from("traffic_divisions").select("*").order("name_en"),
    supabase.from("traffic_zones").select("*").order("name_en"),
    supabase.from("traffic_zone_boundaries").select("*").order("zone_id").order("version", { ascending: false }),
    supabase
      .from("officer_zone_assignments")
      .select("id, officer_id, zone_id, is_supervisor, assigned_at, profiles!officer_zone_assignments_officer_id_fkey(full_name)")
      .eq("is_active", true),
    supabase
      .from("officer_division_assignments")
      .select("id, admin_id, division_id, assigned_at, profiles!officer_division_assignments_admin_id_fkey(full_name)")
      .eq("is_active", true),
    supabase.from("profiles").select("id, full_name, role").in("role", ["officer", "zone_supervisor"]).eq("is_active", true),
    supabase.from("profiles").select("id, full_name, role").eq("role", "division_admin").eq("is_active", true),
    supabase
      .from("report_jurisdiction_assignments")
      .select("id, report_id, status, review_reason, created_at, reports!report_jurisdiction_assignments_report_id_fkey(report_code, location_label, district, created_at, violation_categories!reports_category_id_fkey(name_en))")
      .eq("status", "manual_review")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Jurisdiction Management</h1>
        <p className="mt-1 text-muted-foreground">
          Traffic divisions, zones, boundary verification, officer assignment, and the manual review queue for
          reports that couldn&apos;t be auto-routed.
        </p>
      </div>

      <JurisdictionManager
        divisions={divisions ?? []}
        zones={zones ?? []}
        boundaries={boundaries ?? []}
        officerZoneAssignments={(officerZoneAssignments ?? []) as any}
        divisionAssignments={(divisionAssignments ?? []) as any}
        zoneStaff={zoneStaff ?? []}
        divisionAdmins={divisionAdmins ?? []}
        reviewQueue={(reviewQueue ?? []) as any}
      />
    </div>
  );
}
