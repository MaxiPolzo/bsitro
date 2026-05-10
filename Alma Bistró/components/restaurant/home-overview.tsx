import Link from "next/link"
import { ArrowRight, BookOpen, CalendarDays, Heart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

const overviewCards = [
  {
    href: "/menu",
    title: "Nuestra carta",
    description:
      "Explorá los platos destacados y la carta completa en una página dedicada, con la misma estética editorial del sitio.",
    icon: BookOpen,
    cta: "Ir al menú",
  },
  {
    href: "/reservas",
    title: "Reservas",
    description:
      "El flujo completo de reserva ahora vive en su propia página para que la experiencia sea más clara y enfocada.",
    icon: CalendarDays,
    cta: "Reservar ahora",
  },
  {
    href: "/nosotros",
    title: "Nuestra historia",
    description:
      "Conocé la filosofía, al equipo y la identidad de Alma Bistró en un espacio más completo y navegable.",
    icon: Heart,
    cta: "Conocer más",
  },
]

export function HomeOverview() {
  return (
    <section className="py-24 lg:py-32 bg-ivory">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="text-center mb-14">
          <p className="text-sm font-medium tracking-[0.2em] uppercase text-terracotta">
            Explorar el sitio
          </p>
          <h2 className="mt-4 font-serif text-4xl md:text-5xl lg:text-6xl font-bold text-espresso text-balance">
            Una experiencia completa,
            <br />
            <span className="text-terracotta">más allá de la portada</span>
          </h2>
          <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto">
            Alma Bistró ahora se recorre como un sitio real: cada parte importante
            tiene su propia página, sin perder el tono ni la atmósfera original.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {overviewCards.map((card) => {
            const Icon = card.icon

            return (
              <Card
                key={card.href}
                className="group h-full border-0 bg-gradient-to-br from-cream to-ivory shadow-lg hover:shadow-xl transition-all duration-300"
              >
                <CardContent className="p-8 h-full flex flex-col">
                  <div className="w-14 h-14 rounded-2xl bg-terracotta/10 flex items-center justify-center mb-6">
                    <Icon className="w-7 h-7 text-terracotta" />
                  </div>
                  <h3 className="font-serif text-2xl font-bold text-espresso">
                    {card.title}
                  </h3>
                  <p className="mt-4 text-muted-foreground leading-relaxed flex-1">
                    {card.description}
                  </p>
                  <Button
                    asChild
                    variant="ghost"
                    className="mt-6 justify-start px-0 text-terracotta hover:text-copper hover:bg-transparent"
                  >
                    <Link href={card.href}>
                      {card.cta}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </section>
  )
}
