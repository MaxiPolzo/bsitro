// ============================================
// RESTAURANT DATA - Easy to customize
// ============================================

export const RESTAURANT_INFO = {
  name: "Alma Bistró",
  tagline: "Donde cada plato cuenta una historia",
  shortDescription: "Cocina contemporánea latinoamericana con toques mediterráneos",
  fullDescription: `En el corazón de Palermo, Alma Bistró nace de la pasión por crear 
    experiencias gastronómicas memorables. Nuestra cocina fusiona las raíces 
    latinoamericanas con la elegancia mediterránea, creando platos que 
    despiertan los sentidos y alimentan el alma.`,
  address: "Costa Rica 5801, Palermo Hollywood",
  city: "Buenos Aires, Argentina",
  phone: "+54 11 4832-9876",
  email: "reservas@almabistro.com.ar",
  instagram: "@almabistro.ba",
  instagramUrl: "https://instagram.com/almabistro.ba",
  
  // Opening Hours
  hours: {
    weekdays: "Mar - Jue: 19:30 - 00:00",
    weekend: "Vie - Sáb: 19:30 - 01:00",
    sunday: "Dom: 12:30 - 16:00 (Brunch)",
    closed: "Lunes cerrado",
  },
  
  // Available time slots for reservations
  timeSlots: [
    "19:30", "20:00", "20:30", "21:00", "21:30", "22:00", "22:30", "23:00"
  ],
  
  // PDF Menu URL - Replace this with your actual PDF URL
  menuPdfUrl: "https://www.africau.edu/images/default/sample.pdf",
}

export const BRAND_STORY = {
  headline: "Una historia de pasión y sabor",
  paragraphs: [
    `Alma Bistró nació en 2018 de la visión compartida de la Chef Valentina Moreno y 
    el sommelier Martín Echeverría. Ambos soñaban con crear un espacio donde la 
    gastronomía fuera más que alimentación: una experiencia sensorial completa.`,
    
    `Nuestra filosofía se centra en los ingredientes de temporada, trabajando 
    directamente con productores locales de la provincia de Buenos Aires y 
    pequeños agricultores del Noroeste Argentino. Cada plato refleja nuestro 
    compromiso con la sustentabilidad y el respeto por la tierra.`,
    
    `El nombre "Alma" representa lo que buscamos transmitir: cocina con corazón, 
    servicio genuino y una atmósfera que te hace sentir en casa, aunque estés 
    descubriendo sabores completamente nuevos.`,
  ],
  chef: {
    name: "Chef Valentina Moreno",
    title: "Chef Ejecutiva & Co-fundadora",
    quote: "Cocinar es mi forma de contar historias. Cada ingrediente tiene una voz, y mi trabajo es crear la armonía perfecta.",
  },
  values: [
    {
      title: "Ingredientes Locales",
      description: "Trabajamos con más de 20 productores argentinos para traer lo mejor de cada región a tu mesa."
    },
    {
      title: "Sustentabilidad",
      description: "Cocina consciente con el planeta. Reducimos desperdicios y priorizamos prácticas eco-amigables."
    },
    {
      title: "Experiencia Única",
      description: "Cada visita es un viaje sensorial diseñado para crear recuerdos inolvidables."
    }
  ]
}

export const SIGNATURE_DISHES = [
  {
    id: 1,
    name: "Cordero Patagónico",
    description: "Cocción lenta 12 horas, puré de batata ahumada, reducción de Malbec y hierbas de la huerta.",
    category: "Principal",
    price: "$18.500",
    featured: true,
    image: "https://images.unsplash.com/photo-1544025162-d76694265947?w=600&q=80",
  },
  {
    id: 2,
    name: "Risotto de Hongos Silvestres",
    description: "Arroz carnaroli, mix de hongos patagónicos, parmesano 36 meses y aceite de trufa.",
    category: "Principal",
    price: "$14.200",
    featured: true,
    image: "https://images.unsplash.com/photo-1476124369491-e7addf5db371?w=600&q=80",
  },
  {
    id: 3,
    name: "Ceviche Nikkei",
    description: "Corvina fresca, leche de tigre con ají amarillo, chips de camote y maíz cancha.",
    category: "Entrada",
    price: "$9.800",
    featured: true,
    image: "https://images.unsplash.com/photo-1535399831218-d5bd36d1a6b3?w=600&q=80",
  },
  {
    id: 4,
    name: "Tarta de Chocolate Origen",
    description: "Chocolate 70% cacao ecuatoriano, cremoso de café, crumble de avellanas y helado de vainilla.",
    category: "Postre",
    price: "$7.500",
    featured: true,
    image: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600&q=80",
  },
]

export const MENU_CATEGORIES = [
  { id: "entradas", name: "Entradas", icon: "Leaf" },
  { id: "principales", name: "Principales", icon: "ChefHat" },
  { id: "postres", name: "Postres", icon: "Cake" },
  { id: "bebidas", name: "Bebidas", icon: "Wine" },
]

// Full menu items by category (3 items each for "Destacados" view)
export const FULL_MENU = {
  entradas: [
    {
      name: "Ceviche Nikkei",
      description: "Corvina fresca, leche de tigre con ají amarillo, chips de camote y maíz cancha.",
      image: "https://images.unsplash.com/photo-1535399831218-d5bd36d1a6b3?w=600&q=80",
    },
    {
      name: "Burrata con Tomates Ancestrales",
      description: "Burrata cremosa, tomates de temporada, albahaca fresca y reducción de balsámico.",
      image: "https://images.unsplash.com/photo-1608897013039-887f21d8c804?w=600&q=80",
    },
    {
      name: "Pulpo a la Parrilla",
      description: "Pulpo español braseado, hummus de garbanzos, pimentón ahumado y aceite de oliva.",
      image: "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=600&q=80",
    },
  ],
  principales: [
    {
      name: "Cordero Patagónico",
      description: "Cocción lenta 12 horas, puré de batata ahumada, reducción de Malbec y hierbas de la huerta.",
      image: "https://images.unsplash.com/photo-1544025162-d76694265947?w=600&q=80",
    },
    {
      name: "Risotto de Hongos Silvestres",
      description: "Arroz carnaroli, mix de hongos patagónicos, parmesano 36 meses y aceite de trufa.",
      image: "https://images.unsplash.com/photo-1476124369491-e7addf5db371?w=600&q=80",
    },
    {
      name: "Bife de Chorizo Premium",
      description: "Corte premium de 400g, costra de hierbas, papas soufflé y chimichurri de la casa.",
      image: "https://images.unsplash.com/photo-1600891964092-4316c288032e?w=600&q=80",
    },
  ],
  postres: [
    {
      name: "Tarta de Chocolate Origen",
      description: "Chocolate 70% cacao ecuatoriano, cremoso de café, crumble de avellanas y helado de vainilla.",
      image: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600&q=80",
    },
    {
      name: "Cheesecake de Frutos Rojos",
      description: "Base crocante, mousse de queso crema, compota de frutos del bosque y merengue.",
      image: "https://images.unsplash.com/photo-1565958011703-44f9829ba187?w=600&q=80",
    },
    {
      name: "Tiramisú Clásico",
      description: "Bizcochuelo de café, mascarpone italiano, cacao amargo y amaretto.",
      image: "https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=600&q=80",
    },
  ],
  bebidas: [
    {
      name: "Selección de Malbec",
      description: "Copa de Malbec premium de Mendoza, notas de frutos rojos y roble francés.",
      image: "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=600&q=80",
    },
    {
      name: "Cocktail de la Casa",
      description: "Gin artesanal argentino, pepino, albahaca fresca, lima y tónica premium.",
      image: "https://images.unsplash.com/photo-1536935338788-846bb9981813?w=600&q=80",
    },
    {
      name: "Café de Especialidad",
      description: "Blend exclusivo de granos colombianos y brasileños, preparado en método V60.",
      image: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&q=80",
    },
  ],
}

export const STATS = [
  { value: "6+", label: "Años de excelencia" },
  { value: "50K+", label: "Comensales felices" },
  { value: "98%", label: "Recomendaciones" },
  { value: "4.9", label: "Estrellas Google" },
]

export const TESTIMONIALS = [
  {
    quote: "Una experiencia gastronómica que trasciende lo culinario. Cada plato es una obra de arte.",
    author: "Revista Cuisine",
    rating: 5,
  },
  {
    quote: "El mejor cordero patagónico que probé en Buenos Aires. Ambiente íntimo y servicio impecable.",
    author: "María García, Food Blogger",
    rating: 5,
  },
  {
    quote: "Alma Bistró redefine la cocina fusión argentina. Imprescindible para los amantes de la buena mesa.",
    author: "Guía Óleo",
    rating: 5,
  },
]

// Blocked dates for reservation demo (format: YYYY-MM-DD)
export const BLOCKED_DATES = [
  "2026-03-20",
  "2026-03-21",
  "2026-03-25",
  "2026-03-28",
  "2026-04-01",
  "2026-04-05",
  "2026-04-10",
  "2026-04-15",
]

// Maximum guests per reservation
export const MAX_GUESTS = 12

export function buildWhatsAppUrl(phone: string) {
  const digits = phone.replace(/\D/g, "")
  return `https://wa.me/${digits}`
}
