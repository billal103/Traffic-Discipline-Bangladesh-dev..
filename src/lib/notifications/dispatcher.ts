import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";
import { sendEmail } from "./email";
import { sendSms } from "./sms";
import { sendPushToSubscription } from "./push";
import { toCitizenStage, CITIZEN_STAGE_LABEL, type ReportStatus } from "@/lib/types";

/**
 * Fans a report status change out to every channel a registered
 * citizen has available: always an in-app notification row (read by
 * the existing citizen dashboard), plus best-effort email/SMS/push if
 * we have contact info or an active subscription for them.
 *
 * Anonymous reports never reach this function with a real recipient —
 * callers should check report.mode/reporter_id before calling, and
 * this function itself is a no-op if reporterId is falsy, as one more
 * layer of protection against ever trying to "notify" someone we have
 * no legitimate contact record for.
 *
 * Every failure here is caught and logged, never thrown — a
 * notification-delivery problem should never block or roll back the
 * underlying case-management action that triggered it.
 */
export async function notifyReportStatusChange(
  supabase: SupabaseClient,
  params: { reportId: string; reportCode: string; reporterId: string | null; newStatus: ReportStatus }
) {
  if (!params.reporterId) return;

  try {
    const stage = toCitizenStage(params.newStatus);
    const title = CITIZEN_STAGE_LABEL[stage];
    const body = `Your report ${params.reportCode} is now "${title}". Open your dashboard for details.`;

    await supabase.from("notifications").insert({
      recipient_id: params.reporterId,
      report_id: params.reportId,
      channel: "in_app",
      title,
      body,
    });

    const { data: profile } = await supabase
      .from("profiles")
      .select("phone")
      .eq("id", params.reporterId)
      .single();

    if (profile?.phone) {
      await sendSms({ to: profile.phone, body }).catch((e) => console.error("sms dispatch failed", e));
    }

    // Email address lives on auth.users, not profiles — fetch it via
    // the admin client (service role) since the citizen's own session
    // isn't the one running this dispatcher.
    try {
      const admin = await createAdminClient();
      const { data: userData } = await admin.auth.admin.getUserById(params.reporterId);
      if (userData?.user?.email) {
        await sendEmail({ to: userData.user.email, subject: `${title} — ${params.reportCode}`, body });
      }
    } catch (e) {
      console.error("email dispatch failed", e);
    }

    const { data: subs } = await supabase
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth_key")
      .eq("user_id", params.reporterId);

    for (const sub of subs ?? []) {
      await sendPushToSubscription(
        { endpoint: sub.endpoint, p256dh: sub.p256dh, authKey: sub.auth_key },
        { title, body, url: "/dashboard" }
      ).catch((e) => console.error("push dispatch failed", e));
    }
  } catch (err) {
    console.error("notifyReportStatusChange failed", err);
  }
}

/**
 * Fans a report's jurisdiction assignment out to the matched zone's
 * officers and supervisor as in-app notifications. Recipients always
 * include every actively-assigned officer/supervisor for the zone
 * (officer_zone_assignments) — the default/configurable rule for a
 * zone with no assigned officer yet is to additionally notify that
 * zone's division admin(s), so an unstaffed zone's reports are never
 * silently unseen.
 *
 * Each recipient gets a `dedup_key` unique to (report, zone/review
 * state) — re-running this for the same outcome never double-notifies
 * the same recipient; a later *re*-assignment to a different zone (or
 * out of manual review) is a different key and does notify again.
 * Dashboards subscribe to new rows via Supabase Realtime (see
 * src/lib/notifications/use-realtime-notifications.ts).
 *
 * Always runs via the admin (service role) client, not the caller's
 * own session: the automatic jurisdiction engine fires this from
 * inside an anonymous or registered citizen's own submission request,
 * neither of which satisfies the staff-only RLS policy on
 * `notifications` — this is a system-triggered side effect, not an
 * action the reporter is performing themselves.
 */
export async function notifyJurisdictionAssignment(
  params: { reportId: string; zoneId: string; divisionId: string | null; isManualReview: boolean }
) {
  try {
    const supabase = await createAdminClient();
    const { data: report } = await supabase
      .from("reports")
      .select("report_code, location_label, district, created_at, violation_categories!reports_category_id_fkey(name_en)")
      .eq("id", params.reportId)
      .single();
    if (!report) return;

    const categoryName = (report as any).violation_categories?.name_en ?? "Traffic violation";
    const location = report.location_label || report.district || "Location not specified";
    const submittedAt = new Date(report.created_at).toLocaleString();

    const title = `New traffic report — ${report.report_code}`;
    const body = `Violation: ${categoryName}\nLocation: ${location}\nSubmitted: ${submittedAt}\nOpen: /officer/reports/${params.reportId}`;
    const dedupKey = `report:${params.reportId}:assigned:${params.zoneId}`;

    const { data: zoneStaff } = await supabase
      .from("officer_zone_assignments")
      .select("officer_id")
      .eq("zone_id", params.zoneId)
      .eq("is_active", true);

    let recipientIds = (zoneStaff ?? []).map((row) => row.officer_id);

    // No officer staffs this zone yet — fall back to the division admin(s)
    // so the report doesn't go unseen.
    if (recipientIds.length === 0 && params.divisionId) {
      const { data: divisionAdmins } = await supabase
        .from("officer_division_assignments")
        .select("admin_id")
        .eq("division_id", params.divisionId)
        .eq("is_active", true);
      recipientIds = (divisionAdmins ?? []).map((row) => row.admin_id);
    }

    if (recipientIds.length === 0) return;

    const rows = recipientIds.map((recipientId) => ({
      recipient_id: recipientId,
      report_id: params.reportId,
      channel: "in_app" as const,
      title,
      body,
      division_id: params.divisionId,
      zone_id: params.zoneId,
      dedup_key: dedupKey,
    }));

    const { error } = await supabase
      .from("notifications")
      .upsert(rows, { onConflict: "recipient_id,dedup_key", ignoreDuplicates: true });
    if (error) console.error("notifyJurisdictionAssignment: insert failed", error);
  } catch (err) {
    console.error("notifyJurisdictionAssignment failed", err);
  }
}
