// Datos de ejemplo de la propuesta de la academia. Los precios son de muestra: se ajustan antes de publicar.

export type Modulo = { titulo: string; lecciones: number; minutos: number; precio: number };

export type Curso = {
  slug: string;
  subtitulo: string;
  titulo: string;
  ruta: "Inteligencia artificial" | "Propiedad raíz" | "Agro" | "Crecimiento personal";
  icono: string;
  resumen: string;
  modulos: Modulo[];
  kit?: { nombre: string; precio: number };
};

const m = (titulo: string, lecciones: number, minutos: number, precio: number): Modulo => ({ titulo, lecciones, minutos, precio });

export const CURSOS: Curso[] = [
  {
    slug: "contenido-ia",
    subtitulo: "De cero a tu primer video corto",
    titulo: "Crea contenido con IA",
    ruta: "Inteligencia artificial",
    icono: "ia",
    resumen: "Imágenes, textos y videos cortos para tus redes, paso a paso.",
    modulos: [m("Las herramientas y cómo se conectan", 4, 35, 50000), m("Imágenes y piezas para redes", 5, 50, 50000), m("Tu primer video corto", 5, 55, 50000)],
  },
  {
    slug: "comerciales-ia",
    subtitulo: "Anuncios de 10 a 30 segundos sin productora",
    titulo: "Comerciales con IA",
    ruta: "Inteligencia artificial",
    icono: "comerciales",
    resumen: "Del guion al comercial de 10 a 30 segundos para un producto o un restaurante.",
    modulos: [m("Guion y tomas", 4, 40, 60000), m("Generar las escenas", 6, 70, 100000), m("Voz, música y edición final", 5, 60, 90000)],
  },
  {
    slug: "avatares-ia",
    subtitulo: "Tu presentador digital, con tu voz",
    titulo: "Avatares con IA",
    ruta: "Inteligencia artificial",
    icono: "avatares",
    resumen: "Un presentador digital con tu voz o tu marca, para hablarle a tus clientes.",
    modulos: [m("Diseñar el personaje", 4, 40, 60000), m("Voz y sincronía de labios", 5, 55, 70000), m("Serie de videos con el mismo avatar", 4, 45, 70000)],
  },
  {
    slug: "agentes-web",
    subtitulo: "Un asistente que atiende y vende por ti",
    titulo: "Agentes de IA para tu página web",
    ruta: "Inteligencia artificial",
    icono: "agentes",
    resumen: "Un asistente que responde, agenda y vende en tu página y en WhatsApp.",
    modulos: [m("Qué puede hacer un agente", 3, 30, 70000), m("Enseñarle tu negocio", 5, 60, 90000), m("Conectarlo a tu web y a WhatsApp", 6, 75, 110000), m("Pruebas y mejoras", 4, 45, 80000)],
  },
  {
    slug: "campanas-ia",
    subtitulo: "Anuncios que se miden y se corrigen",
    titulo: "Campañas con IA",
    ruta: "Inteligencia artificial",
    icono: "campanas",
    resumen: "Arma, lanza y mide campañas en redes con ayuda de la IA.",
    modulos: [m("Público, mensaje y oferta", 4, 40, 80000), m("Piezas y textos del anuncio", 5, 55, 100000), m("Lanzar, medir y corregir", 5, 60, 120000)],
  },
  {
    slug: "coliving",
    subtitulo: "De una casa a un negocio de habitaciones",
    titulo: "Cómo hacer coliving",
    ruta: "Propiedad raíz",
    icono: "coliving",
    resumen: "Convertir una casa en habitaciones con zonas comunes: números, obra y operación.",
    modulos: [m("El modelo y sus números", 4, 50, 120000), m("Encontrar y evaluar la casa", 5, 60, 110000), m("Diseño y obra", 5, 65, 110000), m("Operación y ocupación", 4, 50, 110000)],
  },
  {
    slug: "flipping",
    subtitulo: "Comprar, remodelar y vender con ganancia",
    titulo: "Cómo hacer flipping",
    ruta: "Propiedad raíz",
    icono: "flipping",
    resumen: "Comprar, remodelar y vender: cómo elegir la casa y no perder en la obra.",
    modulos: [m("Dónde está el negocio", 4, 45, 120000), m("Comprar bien", 5, 60, 110000), m("Remodelar con presupuesto", 5, 65, 110000), m("Vender rápido", 4, 45, 110000)],
  },
  {
    slug: "orellanas",
    subtitulo: "Del sustrato a la venta, con kit de práctica",
    titulo: "Cultivo de orellanas",
    ruta: "Agro",
    icono: "orellanas",
    resumen: "Aprende a sembrar, cuidar y cosechar orellanas en casa, y a venderlas. El kit te llega a domicilio.",
    modulos: [m("El hongo y el espacio de cultivo", 4, 45, 200000), m("Sustrato y siembra", 6, 75, 250000), m("Incubación y fructificación", 6, 70, 250000), m("Cosecha, empaque y venta", 5, 55, 200000)],
    kit: { nombre: "Kit de práctica de orellanas", precio: 400000 },
  },
  {
    slug: "huerta-en-casa",
    subtitulo: "Cosecha en tu balcón o tu patio",
    titulo: "Huerta en casa",
    ruta: "Agro",
    icono: "huerta",
    resumen: "Sembrar y cosechar en balcón, patio o terraza.",
    modulos: [m("Espacio, luz y recipientes", 4, 40, 60000), m("Siembra y cuidados", 5, 55, 60000), m("Cosecha y control de plagas", 4, 45, 60000)],
  },
  {
    slug: "coaching",
    subtitulo: "Metas claras y equipos que responden",
    titulo: "Coaching y liderazgo",
    ruta: "Crecimiento personal",
    icono: "coaching",
    resumen: "Metas claras, hábitos y cómo dirigir a un equipo.",
    modulos: [m("Tu punto de partida", 4, 40, 70000), m("Metas y hábitos", 5, 50, 70000), m("Liderar a otros", 4, 45, 60000)],
  },
  {
    slug: "inteligencia-financiera",
    subtitulo: "Tus cuentas en orden y tu plata trabajando",
    titulo: "Inteligencia financiera",
    ruta: "Crecimiento personal",
    icono: "finanzas",
    resumen: "Ordenar tus cuentas, ahorrar e invertir con criterio.",
    modulos: [m("Tus números hoy", 4, 40, 70000), m("Presupuesto y deudas", 5, 50, 70000), m("Ahorro e inversión", 5, 55, 80000)],
  },
];

export const INGRESO_MINIMO = 200000;
export const RECARGAS = [50000, 100000, 200000, 300000, 500000];

export const precioCurso = (c: Curso) => c.modulos.reduce((s, x) => s + x.precio, 0) + (c.kit?.precio ?? 0);
export const leccionesCurso = (c: Curso) => c.modulos.reduce((s, x) => s + x.lecciones, 0);
export const duracion = (minutos: number) => (minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${minutos % 60} min` : ""}`);
export const duracionCurso = (c: Curso) => duracion(c.modulos.reduce((s, x) => s + x.minutos, 0));
export const pesos = (n: number) => "$" + n.toLocaleString("es-CO");
export const RUTAS = ["Inteligencia artificial", "Propiedad raíz", "Agro", "Crecimiento personal"] as const;
