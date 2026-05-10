"use client"

import { motion, useScroll, useTransform } from "framer-motion"
import { useRef } from "react"
import { Quote, Leaf, Heart, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { BRAND_STORY } from "@/lib/restaurant-data"

export function AboutSection() {
  const containerRef = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"],
  })

  const y = useTransform(scrollYProgress, [0, 1], [50, -50])

  const iconMap = {
    0: Leaf,
    1: Heart,
    2: Sparkles,
  }

  return (
    <section
      id="nosotros"
      ref={containerRef}
      className="py-24 lg:py-32 bg-espresso text-ivory overflow-hidden"
    >
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <Badge variant="outline" className="mb-4 border-terracotta/50 text-terracotta bg-terracotta/10">
            Nuestra Historia
          </Badge>
          <h2 className="font-serif text-4xl md:text-5xl lg:text-6xl font-bold text-balance">
            {BRAND_STORY.headline.split(" ").slice(0, 2).join(" ")}
            <br />
            <span className="text-terracotta">{BRAND_STORY.headline.split(" ").slice(2).join(" ")}</span>
          </h2>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
          {/* Left Content - Story */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="space-y-6"
          >
            {BRAND_STORY.paragraphs.map((paragraph, index) => (
              <motion.p
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="text-ivory/80 leading-relaxed"
              >
                {paragraph}
              </motion.p>
            ))}

            {/* Chef Quote */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="relative mt-10 pl-6 border-l-2 border-terracotta/50"
            >
              <Quote className="absolute -left-4 -top-2 w-8 h-8 text-terracotta fill-terracotta/20" />
              <p className="font-serif text-lg italic text-ivory/90">
                &ldquo;{BRAND_STORY.chef.quote}&rdquo;
              </p>
              <div className="mt-4">
                <p className="font-semibold text-ivory">{BRAND_STORY.chef.name}</p>
                <p className="text-sm text-ivory/60">{BRAND_STORY.chef.title}</p>
              </div>
            </motion.div>
          </motion.div>

          {/* Right Content - Images */}
          <motion.div
            style={{ y }}
            className="relative h-[500px] lg:h-[600px]"
          >
            {/* Main Image */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="absolute top-0 right-0 w-4/5 h-[60%] rounded-2xl overflow-hidden shadow-2xl"
            >
              <img
                src="https://images.unsplash.com/photo-1600565193348-f74bd3c7ccdf?w=800&q=80"
                alt="Chef preparando un plato"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-espresso/50 to-transparent" />
            </motion.div>

            {/* Secondary Image */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="absolute bottom-0 left-0 w-2/3 h-[50%] rounded-2xl overflow-hidden shadow-2xl border-4 border-espresso"
            >
              <img
                src="https://images.unsplash.com/photo-1551218808-94e220e084d2?w=600&q=80"
                alt="Interior del restaurante"
                className="w-full h-full object-cover"
              />
            </motion.div>

            {/* Decorative Element */}
            <div className="absolute top-1/4 -left-4 w-24 h-24 border-2 border-terracotta/30 rounded-full -z-10" />
          </motion.div>
        </div>

        {/* Values Cards */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mt-20 lg:mt-32"
        >
          <div className="grid md:grid-cols-3 gap-6">
            {BRAND_STORY.values.map((value, index) => {
              const Icon = iconMap[index as keyof typeof iconMap]
              return (
                <motion.div
                  key={value.title}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                >
                  <Card className="h-full bg-charcoal/50 border-ivory/10 backdrop-blur-sm">
                    <CardContent className="p-8">
                      <div className="w-12 h-12 rounded-xl bg-terracotta/20 flex items-center justify-center mb-4">
                        <Icon className="w-6 h-6 text-terracotta" />
                      </div>
                      <h3 className="font-serif text-xl font-bold text-ivory mb-3">
                        {value.title}
                      </h3>
                      <p className="text-ivory/70 leading-relaxed">
                        {value.description}
                      </p>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        </motion.div>

        {/* Gallery Strip */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mt-20 lg:mt-32"
        >
          <div className="flex gap-4 overflow-hidden">
            {[
              "https://images.unsplash.com/photo-1559339352-11d035aa65de?w=400&q=80",
              "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=80",
              "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=400&q=80",
              "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=400&q=80",
              "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400&q=80",
            ].map((src, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: index * 0.05 }}
                className="flex-shrink-0 w-48 h-32 rounded-xl overflow-hidden"
              >
                <img
                  src={src}
                  alt={`Galería ${index + 1}`}
                  className="w-full h-full object-cover hover:scale-110 transition-transform duration-500"
                />
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  )
}
