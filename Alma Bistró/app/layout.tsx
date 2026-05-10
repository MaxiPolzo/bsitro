import type { Metadata } from 'next'
import { DM_Sans, Playfair_Display } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const dmSans = DM_Sans({ 
  subsets: ["latin"],
  variable: '--font-dm-sans',
  display: 'swap',
})

const playfair = Playfair_Display({ 
  subsets: ["latin"],
  variable: '--font-playfair',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Alma Bistró | Cocina Contemporánea en Buenos Aires',
  description: 'Experiencia gastronómica única donde la tradición latinoamericana se encuentra con la elegancia mediterránea. Reserva tu mesa en el corazón de Palermo.',
  keywords: ['restaurante', 'Buenos Aires', 'Palermo', 'gastronomía', 'cocina fusión', 'reservas'],
  openGraph: {
    title: 'Alma Bistró | Cocina Contemporánea',
    description: 'Donde cada plato cuenta una historia. Fusión latinoamericana y mediterránea en el corazón de Palermo.',
    type: 'website',
    locale: 'es_AR',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="es" className={`${dmSans.variable} ${playfair.variable}`}>
      <body className="font-sans antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
