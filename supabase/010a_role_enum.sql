-- =====================================================================
-- Migration 010a — add the two jurisdiction-related roles to user_role.
-- Must commit in its own transaction before 010_jurisdiction.sql runs
-- (same reason as 002a_status_enum.sql / 005a_notification_channel_enum.sql:
-- a newly added enum value isn't visible to statements in the same
-- transaction that added it).
-- =====================================================================

alter type user_role add value if not exists 'division_admin';
alter type user_role add value if not exists 'zone_supervisor';
