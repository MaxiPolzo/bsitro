"use client"

import Link from "next/link"
import { motion } from "framer-motion"
import { MapPin, Phone, Mail, Clock, Instagram, ArrowUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { RESTAURANT_INFO } from "@/lib/restaurant-data"
import { SITE_NAVIGATION } from "@/lib/site-navigation"

export function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  return (
    <footer className="bg-espresso text-ivory">
      <div className="mx-auto max-w-7xl px-6 lg:px-8 py-16 lg:py-20">
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-1"
          >
            <Link href="/">
              <span className="font-serif text-2xl font-bold tracking-tight">
                {RESTAURANT_INFO.name.split(" ")[0]}
              </span>
              <span className="font-serif text-2xl font-light tracking-tight text-terracotta">
                {" "}
                {RESTAURANT_INFO.name.split(" ")[1]}
              </span>
            </Link>
            <p className="mt-4 text-sm text-ivory/70 leading-relaxed max-w-xs">
              {RESTAURANT_INFO.tagline}. Cocina contemporánea latinoamericana con
              toques mediterráneos en el corazón de Palermo.
            </p>
            <a
              href={RESTAURANT_INFO.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 mt-6 text-terracotta hover:text-copper transition-colors"
            >
              <Instagram className="w-5 h-5" />
              <span className="text-sm font-medium">{RESTAURANT_INFO.instagram}</span>
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <h4 className="font-semibold text-ivory mb-4">Navegación</h4>
            <nav className="flex flex-col gap-3">
              {SITE_NAVIGATION.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-sm text-ivory/70 hover:text-terracotta transition-colors"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <h4 className="font-semibold text-ivory mb-4">Contacto</h4>
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-terracotta flex-shrink-0 mt-0.5" />
                <div className="text-sm text-ivory/70">
                  <p>{RESTAURANT_INFO.address}</p>
                  <p>{RESTAURANT_INFO.city}</p>
                </div>
              </div>
              <a
                href={`tel:${RESTAURANT_INFO.phone}`}
                className="flex items-center gap-3 text-sm text-ivory/70 hover:text-terracotta transition-colors"
              >
                <Phone className="w-5 h-5 text-terracotta flex-shrink-0" />
                {RESTAURANT_INFO.phone}
              </a>
              <a
                href={`mailto:${RESTAURANT_INFO.email}`}
                className="flex items-center gap-3 text-sm text-ivory/70 hover:text-terracotta transition-colors"
              >
                <Mail className="w-5 h-5 text-terracotta flex-shrink-0" />
                {RESTAURANT_INFO.email}
              </a>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <h4 className="font-semibold text-ivory mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5 text-terracotta" />
              Horarios
            </h4>
            <div className="space-y-2 text-sm text-ivory/70">
              <p>{RESTAURANT_INFO.hours.weekdays}</p>
              <p>{RESTAURANT_INFO.hours.weekend}</p>
              <p>{RESTAURANT_INFO.hours.sunday}</p>
              <p className="text-terracotta font-medium">{RESTAURANT_INFO.hours.closed}</p>
            </div>
          </motion.div>
        </div>
      </div>

      <Separator className="bg-ivory/10" />

      <div className="mx-auto max-w-7xl px-6 lg:px-8 py-6">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-xs text-ivory/50 text-center md:text-left">
            © {new Date().getFullYear()} {RESTAURANT_INFO.name}. Todos los derechos
            reservados. Sitio creado para demostración.
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={scrollToTop}
            className="text-ivory/50 hover:text-terracotta hover:bg-terracotta/10"
          >
            Volver arriba
            <ArrowUp className="w-4 h-4 ml-2" />
          </Button>
        </div>
      </div>
    </footer>
  )
}
