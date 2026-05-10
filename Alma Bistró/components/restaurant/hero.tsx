"use client"

import Link from "next/link"
import { motion, useScroll, useTransform } from "framer-motion"
import { useRef } from "react"
import { ArrowRight, Clock, MapPin, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RESTAURANT_INFO, STATS } from "@/lib/restaurant-data"

export function Hero() {
  const containerRef = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  })

  const y1 = useTransform(scrollYProgress, [0, 1], [0, -100])
  const y2 = useTransform(scrollYProgress, [0, 1], [0, -200])
  const opacity = useTransform(scrollYProgress, [0, 0.5], [1, 0])

  return (
    <section
      id="inicio"
      ref={containerRef}
      className="relative min-h-screen overflow-hidden bg-gradient-to-b from-cream to-ivory"
    >
      <div className="absolute inset-0 overflow-hidden">
        <motion.div
          style={{ y: y1, opacity }}
          className="absolute -top-20 -right-20 w-96 h-96 rounded-full bg-terracotta/5 blur-3xl"
        />
        <motion.div
          style={{ y: y2, opacity }}
          className="absolute top-1/3 -left-32 w-80 h-80 rounded-full bg-sand/50 blur-3xl"
        />
      </div>

      <div className="relative mx-auto max-w-7xl px-6 lg:px-8 pt-32 pb-20 lg:pt-40">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="relative z-10"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2, duration: 0.5 }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-terracotta/10 border border-terracotta/20 mb-8"
            >
              <Star className="w-4 h-4 text-terracotta fill-terracotta" />
              <span className="text-sm font-medium text-terracotta">
                Experiencia Gastronómica Premium
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.6 }}
              className="font-serif text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-espresso leading-[1.1] text-balance"
            >
              {RESTAURANT_INFO.name.split(" ")[0]}
              <br />
              <span className="text-terracotta">{RESTAURANT_INFO.name.split(" ")[1]}</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.6 }}
              className="mt-4 font-serif text-xl md:text-2xl text-charcoal/80 italic"
            >
              {RESTAURANT_INFO.tagline}
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.6 }}
              className="mt-6 text-lg text-muted-foreground leading-relaxed max-w-lg"
            >
              {RESTAURANT_INFO.shortDescription}. Reserva tu experiencia en el corazón
              de Palermo.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6, duration: 0.6 }}
              className="mt-10 flex flex-wrap gap-4"
            >
              <Button
                size="lg"
                asChild
                className="bg-terracotta hover:bg-copper text-ivory font-medium px-8 py-6 text-base transition-all duration-300 hover:shadow-xl hover:shadow-terracotta/20 group"
              >
                <Link href="/reservas">
                  Reservar Mesa
                  <ArrowRight className="ml-2 w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="border-espresso/20 text-espresso hover:bg-espresso/5 font-medium px-8 py-6 text-base"
              >
                <Link href="/menu">Ver Menú</Link>
              </Button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.8, duration: 0.6 }}
              className="mt-10 flex flex-wrap gap-4"
            >
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <MapPin className="w-4 h-4 text-terracotta" />
                <span>Palermo Hollywood, Buenos Aires</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="w-4 h-4 text-terracotta" />
                <span>Mar - Dom desde las 19:30hs</span>
              </div>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.8 }}
            className="relative h-[500px] lg:h-[600px]"
          >
            <div className="absolute top-0 right-0 w-4/5 h-[70%] rounded-2xl overflow-hidden shadow-2xl shadow-espresso/10">
              <div className="absolute inset-0 bg-gradient-to-t from-espresso/30 to-transparent z-10" />
              <img
                src="https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=800&q=80"
                alt="Interior elegante del restaurante"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="absolute bottom-0 left-0 w-2/3 h-[45%] rounded-2xl overflow-hidden shadow-2xl shadow-espresso/10 border-4 border-ivory">
              <img
                src="https://images.unsplash.com/photo-1546039907-7fa05f864c02?w=600&q=80"
                alt="Plato gourmet del restaurante"
                className="w-full h-full object-cover"
              />
            </div>

            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 1, duration: 0.6 }}
              className="absolute top-4 left-4 bg-ivory/95 backdrop-blur-sm rounded-xl p-4 shadow-lg border border-sand"
            >
              <div className="flex items-center gap-3">
                <div className="flex -space-x-2">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="w-8 h-8 rounded-full bg-gradient-to-br from-terracotta to-copper border-2 border-ivory"
                    />
                  ))}
                </div>
                <div>
                  <p className="text-sm font-semibold text-espresso">+50K</p>
                  <p className="text-xs text-muted-foreground">Comensales felices</p>
                </div>
              </div>
            </motion.div>

            <div className="absolute -bottom-4 -right-4 w-32 h-32 border-2 border-terracotta/20 rounded-2xl -z-10" />
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1, duration: 0.6 }}
          className="mt-20 lg:mt-32"
        >
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {STATS.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.1 + index * 0.1, duration: 0.5 }}
                className="text-center"
              >
                <div className="font-serif text-4xl md:text-5xl font-bold text-terracotta">
                  {stat.value}
                </div>
                <div className="mt-2 text-sm text-muted-foreground">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5, duration: 0.6 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2"
        >
          <span className="text-xs text-muted-foreground tracking-widest uppercase">
            Descubre más
          </span>
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 1.5, repeat: Infinity }}
            className="w-5 h-8 rounded-full border-2 border-terracotta/30 flex items-start justify-center p-1"
          >
            <div className="w-1 h-2 rounded-full bg-terracotta" />
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
