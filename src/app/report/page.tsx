import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { ReportWizard } from "@/components/report/report-wizard";
import { HowToBanner } from "@/components/report/how-to-banner";

export const dynamic = "force-dynamic";

export const metadata = { title: "Report a Violation — Traffic Discipline Bangladesh" };

export default function ReportPage() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="container py-10 lg:py-14">
        <HowToBanner />
        <ReportWizard />
      </main>
      <Footer />
    </>
  );
}
