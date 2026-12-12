"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useRealtimeNotifications } from "@/lib/notifications/use-realtime-notifications";
import type { NotificationRow } from "@/lib/types";

/**
 * First real consumer of the Supabase Realtime notification pipeline —
 * proves the jurisdiction engine's zone-officer notifications arrive
 * live. Full per-zone/per-division dashboards (with their own
 * notification feeds) are a follow-up pass; this wires the existing
 * officer console's header so new assignments show up without a
 * refresh today.
 */
export function NotificationBell({ userId, initial }: { userId: string; initial: NotificationRow[] }) {
  const { notifications, unreadCount } = useRealtimeNotifications(userId, initial);
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-md border border-input bg-background hover:bg-secondary"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <Badge variant="destructive" className="absolute -right-1.5 -top-1.5 h-5 min-w-5 justify-center px-1 text-[10px]">
            {unreadCount > 9 ? "9+" : unreadCount}
          </Badge>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-md border bg-popover p-2 shadow-md">
          {notifications.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            <ul className="max-h-96 space-y-1 overflow-y-auto">
              {notifications.map((n) => (
                <li key={n.id} className="rounded-md p-2 text-sm hover:bg-secondary">
                  <Link href={n.report_id ? `/officer/reports/${n.report_id}` : "#"} onClick={() => setOpen(false)}>
                    <p className="font-medium">{n.title}</p>
                    <p className="whitespace-pre-line text-xs text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{new Date(n.created_at).toLocaleString()}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
