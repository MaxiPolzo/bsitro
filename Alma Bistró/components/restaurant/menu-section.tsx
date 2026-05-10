"use client"

import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Leaf, ChefHat, Cake, Wine, ExternalLink, FileText, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { MENU_CATEGORIES, RESTAURANT_INFO, FULL_MENU } from "@/lib/restaurant-data"

const iconMap = {
  Leaf,
  ChefHat,
  Cake,
  Wine,
}

type CategoryId = keyof typeof FULL_MENU

export function MenuSection() {
  const [activeTab, setActiveTab] = useState("destacados")
  const [activeCategory, setActiveCategory] = useState<CategoryId>("entradas")
  const [pdfError, setPdfError] = useState(false)

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  }

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 },
  }

  const currentMenuItems = FULL_MENU[activeCategory]

  return (
    <section id="menu" className="py-24 lg:py-32 bg-ivory">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <Badge variant="outline" className="mb-4 border-terracotta/30 text-terracotta">
            Nuestra Carta
          </Badge>
          <h2 className="font-serif text-4xl md:text-5xl lg:text-6xl font-bold text-espresso text-balance">
            Una experiencia para
            <br />
            <span className="text-terracotta">cada sentido</span>
          </h2>
          <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto">
            Cada plato es una composición de sabores, texturas y presentación.
            Descubrí nuestra carta diseñada con pasión por la Chef Valentina Moreno.
          </p>
        </motion.div>

        {/* Tabs Navigation - Only 2 tabs */}
        <Tabs defaultValue="destacados" className="w-full" onValueChange={setActiveTab}>
          <TabsList className="w-full max-w-md mx-auto grid grid-cols-2 h-auto gap-2 bg-sand/50 p-2 rounded-xl mb-12">
            <TabsTrigger
              value="destacados"
              className="data-[state=active]:bg-terracotta data-[state=active]:text-ivory py-3"
            >
              Destacados
            </TabsTrigger>
            <TabsTrigger
              value="carta"
              className="data-[state=active]:bg-terracotta data-[state=active]:text-ivory py-3"
            >
              <FileText className="w-4 h-4 mr-2" />
              Carta Completa
            </TabsTrigger>
          </TabsList>

          {/* Destacados Tab - With Category Buttons */}
          <TabsContent value="destacados">
            {/* Category Buttons */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5 }}
              className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12"
            >
              {MENU_CATEGORIES.map((category, index) => {
                const IconComponent = iconMap[category.icon as keyof typeof iconMap]
                const isActive = activeCategory === category.id
                return (
                  <motion.div
                    key={category.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                  >
                    <Card 
                      className={`group h-full border-0 shadow-md hover:shadow-xl transition-all duration-300 cursor-pointer ${
                        isActive 
                          ? "bg-terracotta ring-2 ring-terracotta" 
                          : "bg-gradient-to-br from-cream to-ivory hover:from-sand/50 hover:to-cream"
                      }`}
                      onClick={() => setActiveCategory(category.id as CategoryId)}
                    >
                      <CardContent className="p-6 text-center">
                        <div className={`w-14 h-14 mx-auto mb-3 rounded-full flex items-center justify-center transition-colors ${
                          isActive 
                            ? "bg-ivory/20" 
                            : "bg-terracotta/10 group-hover:bg-terracotta/20"
                        }`}>
                          <IconComponent className={`w-7 h-7 ${isActive ? "text-ivory" : "text-terracotta"}`} />
                        </div>
                        <h3 className={`font-serif text-lg font-bold ${isActive ? "text-ivory" : "text-espresso"}`}>
                          {category.name}
                        </h3>
                      </CardContent>
                    </Card>
                  </motion.div>
                )
              })}
            </motion.div>

            {/* Menu Items Grid - 3 items per category */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeCategory}
                variants={container}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0 }}
                className="grid md:grid-cols-3 gap-6"
              >
                {currentMenuItems.map((dish, index) => (
                  <motion.div 
                    key={`${activeCategory}-${index}`} 
                    variants={item}
                  >
                    <Card className="group overflow-hidden border-0 shadow-lg hover:shadow-xl transition-all duration-500 bg-card h-full">
                      <CardContent className="p-0 flex flex-col h-full">
                        {/* Image */}
                        <div className="relative w-full h-48 overflow-hidden">
                          <img
                            src={dish.image}
                            alt={dish.name}
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-espresso/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                        </div>
                        {/* Content */}
                        <div className="flex-1 p-6 flex flex-col">
                          <h3 className="font-serif text-xl font-bold text-espresso group-hover:text-terracotta transition-colors">
                            {dish.name}
                          </h3>
                          <p className="mt-3 text-sm text-muted-foreground leading-relaxed flex-1">
                            {dish.description}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </motion.div>
            </AnimatePresence>
          </TabsContent>

          {/* Carta Completa Tab - PDF View */}
          <TabsContent value="carta">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5 }}
              className="space-y-6"
            >
              {/* PDF Info */}
              <div className="bg-cream rounded-xl p-6 text-center">
                <FileText className="w-12 h-12 text-terracotta mx-auto mb-4" />
                <h3 className="font-serif text-xl font-bold text-espresso mb-2">
                  Carta Completa en PDF
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Nuestra carta se actualiza semanalmente según la disponibilidad de ingredientes de temporada.
                </p>
                <div className="flex flex-wrap gap-3 justify-center">
                  <Button
                    variant="outline"
                    className="border-terracotta text-terracotta hover:bg-terracotta hover:text-ivory"
                    onClick={() => window.open(RESTAURANT_INFO.menuPdfUrl, '_blank')}
                  >
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Abrir en nueva pestaña
                  </Button>
                  <Button
                    className="bg-terracotta hover:bg-copper text-ivory"
                    onClick={() => {
                      const link = document.createElement('a')
                      link.href = RESTAURANT_INFO.menuPdfUrl
                      link.download = 'alma-bistro-menu.pdf'
                      link.click()
                    }}
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Descargar PDF
                  </Button>
                </div>
              </div>

              {/* PDF Viewer */}
              <div className="relative bg-charcoal rounded-2xl overflow-hidden shadow-2xl">
                <div className="aspect-[3/4] md:aspect-[16/9] lg:aspect-[2/1]">
                  {!pdfError ? (
                    <iframe
                      src={`${RESTAURANT_INFO.menuPdfUrl}#toolbar=0&navpanes=0`}
                      className="w-full h-full border-0"
                      title="Menú Alma Bistró"
                      onError={() => setPdfError(true)}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-ivory p-8">
                      <FileText className="w-16 h-16 mb-4 opacity-50" />
                      <h4 className="font-serif text-xl font-bold mb-2">
                        No se pudo cargar el PDF
                      </h4>
                      <p className="text-sm text-ivory/70 text-center mb-4">
                        Por favor, intenta abrirlo en una nueva pestaña o descárgalo directamente.
                      </p>
                      <Button
                        variant="outline"
                        className="border-ivory/30 text-ivory hover:bg-ivory/10"
                        onClick={() => window.open(RESTAURANT_INFO.menuPdfUrl, '_blank')}
                      >
                        <ExternalLink className="w-4 h-4 mr-2" />
                        Abrir en nueva pestaña
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Note */}
              <p className="text-center text-xs text-muted-foreground">
                * Los precios pueden variar según la temporada. Última actualización: Marzo 2026
              </p>
            </motion.div>
          </TabsContent>
        </Tabs>
      </div>
    </section>
  )
}
