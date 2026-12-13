-- =====================================================================
-- Migration 012 — DMP traffic zones (25) and control-room numbers
-- Run after 010_jurisdiction.sql and 010_jurisdiction_rls.sql
-- Source: https://dmp.gov.bd/telephone-directory-old/
-- Safe to re-run: existing zones and already-filled contacts are kept.
-- Boundaries are NOT seeded: no verified official zone polygons exist.
-- =====================================================================

insert into public.traffic_zones (division_id, slug, name_en, name_bn, control_room_name, control_room_phone)
select d.id, z.slug, z.name_en, z.name_bn, z.room, z.phone
from (values
  ('ramna', 'shahbag', 'Shahbag Traffic Zone', 'শাহবাগ ট্রাফিক জোন', 'AC Traffic, Shahbag Zone', '01320-042272'),
  ('ramna', 'ramna', 'Ramna Traffic Zone', 'রমনা ট্রাফিক জোন', 'AC Traffic, Ramna Zone', '01320-042275'),
  ('ramna', 'dhanmondi', 'Dhanmondi Traffic Zone', 'ধানমন্ডি ট্রাফিক জোন', 'AC Traffic, Dhanmondi Zone', '01320-042278'),
  ('ramna', 'newmarket', 'New Market Traffic Zone', 'নিউমার্কেট ট্রাফিক জোন', 'AC Traffic, New Market Zone', '01320-042281'),
  ('lalbagh', 'lalbagh', 'Lalbagh Traffic Zone', 'লালবাগ ট্রাফিক জোন', 'AC Traffic, Lalbagh Zone', '01320-042692'),
  ('lalbagh', 'kotwali', 'Kotwali Traffic Zone', 'কোতয়ালী ট্রাফিক জোন', 'AC Traffic, Kotwali Zone', '01320-042695'),
  ('lalbagh', 'fulbaria', 'Fulbaria Traffic Zone', 'ফুলবাড়ীয়া ট্রাফিক জোন', 'AC Traffic, Fulbaria Zone', '01320-042698'),
  ('motijheel', 'motijheel', 'Motijheel Traffic Zone', 'মতিঝিল ট্রাফিক জোন', 'AC Traffic, Motijheel Zone', '01320-043112'),
  ('motijheel', 'sabujbagh', 'Sabujbagh Traffic Zone', 'সবুজবাগ ট্রাফিক জোন', 'AC Traffic, Sabujbagh Zone', '01320-043115'),
  ('motijheel', 'rampura', 'Rampura Traffic Zone', 'রামপুরা ট্রাফিক জোন', 'AC Traffic, Rampura Zone', '01320-043118'),
  ('wari', 'wari', 'Wari Traffic Zone', 'ওয়ারী ট্রাফিক জোন', 'AC Traffic, Wari Zone', '01320-043532'),
  ('wari', 'jatrabari', 'Jatrabari Traffic Zone', 'যাত্রাবাড়ী ট্রাফিক জোন', 'AC Traffic, Jatrabari Zone', '01320-043535'),
  ('wari', 'demra', 'Demra Traffic Zone', 'ডেমরা ট্রাফিক জোন', 'AC Traffic, Demra Zone', '01320-043538'),
  ('uttara', 'uttara-east', 'Uttara East Traffic Zone', 'উত্তরা পূর্ব ট্রাফিক জোন', 'AC Traffic, Uttara East Zone', '01320-043952'),
  ('uttara', 'uttara-west', 'Uttara West Traffic Zone', 'উত্তরা পশ্চিম ট্রাফিক জোন', 'AC Traffic, Uttara West Zone', '01320-043955'),
  ('uttara', 'airport', 'Airport Traffic Zone', 'এয়ারপোর্ট ট্রাফিক জোন', 'AC Traffic, Airport Zone', '01320-043958'),
  ('gulshan', 'gulshan', 'Gulshan Traffic Zone', 'গুলশান ট্রাফিক জোন', 'AC Traffic, Gulshan Zone', '01320-044372'),
  ('gulshan', 'mohakhali', 'Mohakhali Traffic Zone', 'মহাখালী ট্রাফিক জোন', 'AC Traffic, Mohakhali Zone', '01320-044375'),
  ('gulshan', 'badda', 'Badda Traffic Zone', 'বাড্ডা ট্রাফিক জোন', 'AC Traffic, Badda Zone', '01320-044378'),
  ('mirpur', 'mirpur', 'Mirpur Traffic Zone', 'মিরপুর ট্রাফিক জোন', 'AC Traffic, Mirpur Zone', '01320-044792'),
  ('mirpur', 'pallabi', 'Pallabi Traffic Zone', 'পল্লবী ট্রাফিক জোন', 'AC Traffic, Pallabi Zone', '01320-044795'),
  ('mirpur', 'darussalam', 'Darussalam Traffic Zone', 'দারুসসালাম ট্রাফিক জোন', 'AC Traffic, Darussalam Zone', '01320-044798'),
  ('tejgaon', 'tejgaon', 'Tejgaon Traffic Zone', 'তেজগাঁও ট্রাফিক জোন', 'AC Traffic, Tejgaon Zone', '01320-045212'),
  ('tejgaon', 'mohammadpur', 'Mohammadpur Traffic Zone', 'মোহাম্মদপুর ট্রাফিক জোন', 'AC Traffic, Mohammadpur Zone', '01320-045215'),
  ('tejgaon', 'sher-e-bangla-nagar', 'Sher-e-Bangla Nagar Traffic Zone', 'শেরে বাংলা নগর ট্রাফিক জোন', 'AC Traffic, Sher-e-Bangla Nagar Zone', '01320-045218')
) as z(division, slug, name_en, name_bn, room, phone)
join public.traffic_divisions d on d.slug = z.division
on conflict (division_id, slug) do nothing;

update public.traffic_divisions d
set control_room_name = 'DC Traffic, ' || initcap(d.slug), control_room_phone = c.phone
from (values
  ('ramna', '01320-042260'),
  ('lalbagh', '01320-042680'),
  ('motijheel', '01320-043100'),
  ('wari', '01320-043520'),
  ('uttara', '01320-043940'),
  ('gulshan', '01320-044360'),
  ('mirpur', '01320-044780'),
  ('tejgaon', '01320-045200')
) as c(slug, phone)
where d.slug = c.slug and d.control_room_phone is null;
