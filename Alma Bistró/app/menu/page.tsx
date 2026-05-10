import { MenuSection } from "@/components/restaurant/menu-section"
import { SiteShell } from "@/components/restaurant/site-shell"

export default function MenuPage() {
  return (
    <SiteShell>
      <main className="min-h-screen pt-20">
        <MenuSection />
      </main>
    </SiteShell>
  )
}
