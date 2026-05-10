import { HomeOverview } from "@/components/restaurant/home-overview"
import { Hero } from "@/components/restaurant/hero"
import { SiteShell } from "@/components/restaurant/site-shell"
import { Testimonials } from "@/components/restaurant/testimonials"

export default function Home() {
  return (
    <SiteShell>
      <main className="min-h-screen">
        <Hero />
        <HomeOverview />
        <Testimonials />
      </main>
    </SiteShell>
  )
}
