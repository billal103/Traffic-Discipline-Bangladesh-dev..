import type { Metadata } from "next";
import { TraffixHome } from "@/components/home/traffix-home";

export const metadata: Metadata = {
  title: "TRAFFIX — Report. Respond. Reform. | Traffic Discipline Bangladesh",
  description:
    "See a traffic violation? Report it in under 2 minutes with a photo and GPS pin. Anonymous if you want. Track it until it is resolved. All 64 districts.",
};

export default function HomePage() {
  return <TraffixHome />;
}
