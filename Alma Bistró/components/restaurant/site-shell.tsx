import { Navbar } from "@/components/restaurant/navbar"
import { Footer } from "@/components/restaurant/footer"

interface SiteShellProps {
  children: React.ReactNode
}

export function SiteShell({ children }: SiteShellProps) {
  return (
    <>
      <Navbar />
      {children}
      <Footer />
    </>
  )
}
