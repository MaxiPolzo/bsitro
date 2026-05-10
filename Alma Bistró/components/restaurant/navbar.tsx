"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import { Menu, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RESTAURANT_INFO } from "@/lib/restaurant-data"
import { SITE_NAVIGATION } from "@/lib/site-navigation"
import { cn } from "@/lib/utils"

export function Navbar() {
  const pathname = usePathname()
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50)
    }

    window.addEventListener("scroll", handleScroll)
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  useEffect(() => {
    setIsMobileMenuOpen(false)
  }, [pathname])

  return (
    <>
      <motion.header
        className={cn(
          "fixed top-0 left-0 right-0 z-50 transition-all duration-500",
          isScrolled ? "bg-ivory/95 backdrop-blur-md shadow-sm" : "bg-transparent",
        )}
      >
        <nav className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="flex h-20 items-center justify-between">
            <motion.div
              className="relative z-10"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <Link href="/" className="block">
                <span className="font-serif text-2xl font-bold tracking-tight text-espresso">
                  {RESTAURANT_INFO.name.split(" ")[0]}
                </span>
                <span className="font-serif text-2xl font-light tracking-tight text-terracotta">
                  {" "}
                  {RESTAURANT_INFO.name.split(" ")[1]}
                </span>
              </Link>
            </motion.div>

            <div className="hidden md:flex items-center gap-8">
              {SITE_NAVIGATION.map((link) => (
                <motion.div key={link.href} whileHover={{ y: -1 }}>
                  <Link
                    href={link.href}
                    className={cn(
                      "relative font-sans text-sm font-medium transition-colors duration-300",
                      pathname === link.href
                        ? "text-terracotta"
                        : "text-charcoal hover:text-terracotta",
                    )}
                  >
                    {link.label}
                    <span
                      className={cn(
                        "absolute -bottom-1 left-0 h-0.5 bg-terracotta transition-all duration-300",
                        pathname === link.href ? "w-full" : "w-0",
                      )}
                    />
                  </Link>
                </motion.div>
              ))}
              <Button
                asChild
                className="bg-terracotta hover:bg-copper text-ivory font-medium px-6 transition-all duration-300 hover:shadow-lg"
              >
                <Link href="/reservas">Reservar Mesa</Link>
              </Button>
            </div>

            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => setIsMobileMenuOpen((open) => !open)}
              className="md:hidden relative z-10 p-2 text-espresso"
            >
              {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </motion.button>
          </div>
        </nav>
      </motion.header>

      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-40 md:hidden"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-espresso/20 backdrop-blur-sm"
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <motion.nav
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute right-0 top-0 bottom-0 w-72 bg-ivory shadow-2xl"
            >
              <div className="flex flex-col pt-24 px-8 gap-6">
                {SITE_NAVIGATION.map((link, index) => (
                  <motion.div
                    key={link.href}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                  >
                    <Link
                      href={link.href}
                      className={cn(
                        "font-sans text-lg font-medium transition-colors",
                        pathname === link.href
                          ? "text-terracotta"
                          : "text-charcoal hover:text-terracotta",
                      )}
                    >
                      {link.label}
                    </Link>
                  </motion.div>
                ))}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 }}
                  className="pt-4"
                >
                  <Button
                    asChild
                    className="w-full bg-terracotta hover:bg-copper text-ivory font-medium"
                  >
                    <Link href="/reservas">Reservar Mesa</Link>
                  </Button>
                </motion.div>
              </div>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
