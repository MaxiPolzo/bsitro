import { AboutSection } from "@/components/restaurant/about-section"
import { SiteShell } from "@/components/restaurant/site-shell"
import { Testimonials } from "@/components/restaurant/testimonials"

export default function AboutPage() {
  return (
    <SiteShell>
      <main className="min-h-screen pt-20">
        <AboutSection />
        <Testimonials />
      </main>
    </SiteShell>
  )
}
