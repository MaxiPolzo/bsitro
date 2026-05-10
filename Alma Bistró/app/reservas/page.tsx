import { ReservationSection } from "@/components/restaurant/reservation-section"
import { SiteShell } from "@/components/restaurant/site-shell"

export default function ReservationsPage() {
  return (
    <SiteShell>
      <main className="min-h-screen pt-20">
        <ReservationSection />
      </main>
    </SiteShell>
  )
}
