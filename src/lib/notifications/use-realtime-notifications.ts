"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { NotificationRow } from "@/lib/types";

const MAX_KEPT = 20;

/**
 * Live-updates a notification list via Supabase Realtime
 * (postgres_changes on `notifications`, filtered to this recipient) —
 * on top of the existing in-app/email/SMS/push dispatch, this is what
 * lets a dashboard show a new assignment without a page refresh.
 * `initial` is the server-fetched unread list (same query shape as the
 * existing citizen dashboard); new rows are prepended as they arrive.
 *
 * Falls back gracefully to just the initial list if Realtime isn't
 * reachable (e.g. the publication isn't set up on this environment) —
 * it never throws, since a live-update feature failing should never
 * break the rest of the dashboard.
 */
export function useRealtimeNotifications(userId: string, initial: NotificationRow[]) {
  const [notifications, setNotifications] = useState<NotificationRow[]>(initial);
  const supabaseRef = useRef(createClient());

  useEffect(() => {
    if (!userId) return;
    const supabase = supabaseRef.current;

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` },
        (payload: { new: NotificationRow }) => {
          setNotifications((prev) => {
            if (prev.some((n) => n.id === payload.new.id)) return prev;
            return [payload.new, ...prev].slice(0, MAX_KEPT);
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  return { notifications, unreadCount };
}
