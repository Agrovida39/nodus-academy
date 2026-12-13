import Image from "next/image";
import Link from "next/link";
import { CURSOS, INGRESO_MINIMO, RECARGAS, RUTAS, leccionesCurso, pesos, precioCurso } from "@/lib/academia";

function Icono({ nombre, tam = 72, className = "" }: { nombre: string; tam?: number; className?: string }) {
  return <Image src={`/iconos/${nombre}.webp`} alt="" width={tam} height={tam} className={`rounded-2xl ${className}`} />;
}

function Titulo({ etiqueta, children, texto }: { etiqueta: string; children: React.ReactNode; texto?: string }) {
  return (
    <div className="max-w-3xl">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-cian">{etiqueta}</p>
      <h2 className="mt-2 text-2xl font-black leading-tight sm:text-4xl">{children}</h2>
      {texto && <p className="mt-3 text-white/75 sm:text-lg">{texto}</p>}
    </div>
  );
}

const PASOS = [
  { icono: "wallet", titulo: "Entras y cargas tu wallet", texto: `Te registras y haces tu primera carga por PSE: mínimo ${pesos(INGRESO_MINIMO)}. Ese dinero queda como saldo a tu nombre.` },
  { icono: "ia", titulo: "Escoges tus cursos", texto: "Adentro ves todos los cursos con su precio. Pagas con tu saldo el curso completo o módulo por módulo." },
  { icono: "candado", titulo: "Se abren los módulos", texto: "Lo que pagas se desbloquea al instante. Lo que no has pagado se ve con candado y su precio." },
  { icono: "certificado", titulo: "Practicas y te certificas", texto: "Cada curso termina con algo hecho por ti en el laboratorio y un certificado con tu nombre." },
];

const VIDEOS_ADMIN = [
  { n: "1", titulo: "Crear el curso", texto: "Nombre, ruta, ícono, descripción y si lleva kit de práctica." },
  { n: "2", titulo: "Armar los módulos", texto: "Cada módulo tiene su título, su precio y el orden en que aparece." },
  { n: "3", titulo: "Subir las lecciones", texto: "A cada lección se le sube su video, un PDF o guía y, si aplica, un ejercicio del laboratorio." },
  { n: "4", titulo: "Marcar la vista previa", texto: "Una lección queda abierta para todos: es la muestra gratis del curso." },
  { n: "5", titulo: "Publicar", texto: "El curso pasa de borrador a publicado y aparece en el catálogo de los estudiantes." },
];

const PSE = [
  { titulo: "Elige el monto", texto: "El estudiante escoge cuánto recargar." },
  { titulo: "InnovaPay abre PSE", texto: "Se crea el cobro y se abre la página de su banco." },
  { titulo: "Paga en su banco", texto: "Aprueba el débito desde su cuenta, como cualquier pago PSE." },
  { titulo: "InnovaPay confirma", texto: "El banco avisa a InnovaPay y este a la academia, sin intervención de nadie." },
  { titulo: "Saldo cargado", texto: "La wallet sube y queda el movimiento con su referencia." },
];

const CADENA = [
  { icono: "ia", titulo: "Idea y guion", texto: "Un asistente te ayuda a aterrizar el concepto y a escribir el guion." },
  { icono: "comerciales", titulo: "Imágenes y video", texto: "Generas las escenas y armas el comercial o el corto." },
  { icono: "avatares", titulo: "Voz y avatar", texto: "Le pones voz, música o un presentador digital." },
  { icono: "campanas", titulo: "Campaña", texto: "Armas el anuncio, el público y el presupuesto, y lo pruebas." },
  { icono: "agentes", titulo: "Agente que responde", texto: "Un agente atiende a quien escribe por tu página o WhatsApp." },
];

const FASES = [
  { fase: "Fase 1", titulo: "Base de la plataforma", texto: "Registro, wallet, recargas PSE con InnovaPay, catálogo, bloqueo de módulos y reproductor de video." },
  { fase: "Fase 2", titulo: "Panel súper admin", texto: "Crear cursos, subir videos, precios, estudiantes, pagos, ajustes de saldo y despacho de kits." },
  { fase: "Fase 3", titulo: "Laboratorio", texto: "Las herramientas de IA dentro de la academia, con ejercicios guiados en cada lección." },
  { fase: "Fase 4", titulo: "Certificados y comunidad", texto: "Exámenes, certificados verificables y espacio de preguntas por curso." },
];

const DECISIONES = [
  "Los precios reales de cada curso y de cada módulo (los de esta página son de muestra).",
  "Si el saldo de la wallet se puede devolver o solo se usa en cursos, y si vence.",
  "Si pagar el curso completo tiene descuento frente a pagarlo módulo por módulo.",
  "El kit de orellanas: precio, ciudades de envío y quién lo despacha.",
  "Si el uso del laboratorio (generar videos, imágenes) viene incluido en el curso o se descuenta del saldo.",
  "Quién graba cada curso y cuántos salen en el primer lanzamiento.",
];

export default function PropuestaAcademia() {
  const orellanas = CURSOS.find((c) => c.slug === "orellanas")!;
  const contenido = CURSOS.find((c) => c.slug === "contenido-ia")!;
  const faltaOrellanas = precioCurso(orellanas) - INGRESO_MINIMO;

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24">
      {/* Portada */}
      <section className="py-10 sm:py-16">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-cian">Propuesta · Laboratorio y academia</p>
        <h1 className="mt-3 max-w-4xl text-3xl font-black leading-[1.08] sm:text-6xl">
          Una academia donde <span className="texto-marca">cargas saldo, escoges cursos y practicas</span>
        </h1>
        <p className="mt-5 max-w-2xl text-white/80 sm:text-xl">
          El estudiante entra con una wallet recargable, paga cada curso con su saldo y tiene a la mano las
          herramientas para crear conceptos, campañas y pruebas con IA.
        </p>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Link href="/academia/estudiante" className="fondo-marca rounded-xl px-6 py-3.5 text-center font-bold text-white hover:brightness-110">
            Probar el panel del estudiante
          </Link>
          <Link href="/academia/admin" className="rounded-xl border border-white/25 bg-white/5 px-6 py-3.5 text-center font-bold hover:bg-white/10">
            Ver el panel súper admin
          </Link>
        </div>
      </section>

      {/* Cómo funciona */}
      <section className="border-t border-white/10 py-12">
        <Titulo etiqueta="Cómo funciona" texto="Cuatro pasos, siempre los mismos, para cualquier curso.">
          Del registro al certificado
        </Titulo>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map((p, i) => (
            <li key={p.titulo} className="rounded-2xl border border-white/10 bg-noche-800 p-5">
              <div className="flex items-center gap-3">
                <Icono nombre={p.icono} tam={64} />
                <span className="texto-marca text-4xl font-black">{i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-extrabold">{p.titulo}</h3>
              <p className="mt-1.5 text-sm text-white/75">{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Wallet */}
      <section className="border-t border-white/10 py-12">
        <div className="flex items-start gap-4">
          <Icono nombre="wallet" tam={80} className="hidden sm:block" />
          <Titulo etiqueta="La wallet" texto="Es un saldo en pesos a nombre del estudiante. Se carga por PSE y solo se gasta dentro de la academia.">
            Una sola bolsa para pagar todos los cursos
          </Titulo>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-noche-800 p-5">
            <h3 className="font-extrabold">Carga de ingreso</h3>
            <p className="texto-marca mt-2 text-4xl font-black">{pesos(INGRESO_MINIMO)}</p>
            <p className="mt-2 text-sm text-white/75">Es lo mínimo para entrar. No es una matrícula: queda completo como saldo para tus cursos.</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-noche-800 p-5 lg:col-span-2">
            <h3 className="font-extrabold">Recargas</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {RECARGAS.map((r) => (
                <span key={r} className="rounded-full border border-cian/40 bg-cian/10 px-4 py-2 text-sm font-bold text-cian">
                  {pesos(r)}
                </span>
              ))}
              <span className="rounded-full border border-white/20 px-4 py-2 text-sm font-bold text-white/70">Otro valor</span>
            </div>
            <p className="mt-3 text-sm text-white/75">Cuando el saldo no alcanza, la plataforma dice cuánto falta y propone la recarga justa.</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-noche-800 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-white/55">Ejemplo 1 · alcanza con el ingreso</p>
            <div className="mt-3 flex items-center gap-3">
              <Icono nombre={contenido.icono} tam={56} />
              <p className="font-extrabold">{contenido.titulo}</p>
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-white/70">Saldo al entrar</dt><dd className="font-bold">{pesos(INGRESO_MINIMO)}</dd></div>
              <div className="flex justify-between"><dt className="text-white/70">Curso</dt><dd className="font-bold">− {pesos(precioCurso(contenido))}</dd></div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-base"><dt className="font-bold">Te quedan</dt><dd className="font-black text-cian">{pesos(INGRESO_MINIMO - precioCurso(contenido))}</dd></div>
            </dl>
            <p className="mt-3 text-sm text-white/70">Ese saldo sirve para empezar otro curso; se completa con una recarga.</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-noche-800 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-white/55">Ejemplo 2 · curso con kit</p>
            <div className="mt-3 flex items-center gap-3">
              <Icono nombre={orellanas.icono} tam={56} />
              <p className="font-extrabold">{orellanas.titulo} + kit de práctica</p>
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-white/70">Curso con kit</dt><dd className="font-bold">{pesos(precioCurso(orellanas))}</dd></div>
              <div className="flex justify-between"><dt className="text-white/70">Saldo al entrar</dt><dd className="font-bold">− {pesos(INGRESO_MINIMO)}</dd></div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-base"><dt className="font-bold">Falta por recargar</dt><dd className="font-black text-magenta">{pesos(faltaOrellanas)}</dd></div>
            </dl>
            <p className="mt-3 text-sm text-white/70">
              Lo puede recargar de una vez o ir pagando módulo por módulo. El kit se despacha cuando queda pagado.
            </p>
          </div>
        </div>
      </section>

      {/* Catálogo */}
      <section className="border-t border-white/10 py-12">
        <Titulo etiqueta="Los cursos" texto="Cuatro rutas. Cada curso tiene su ícono, sus módulos y su precio a la vista.">
          Lo que el estudiante encuentra adentro
        </Titulo>
        {RUTAS.map((ruta) => (
          <div key={ruta} className="mt-8">
            <h3 className="text-sm font-bold uppercase tracking-[.18em] text-white/60">{ruta}</h3>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CURSOS.filter((c) => c.ruta === ruta).map((c) => (
                <li key={c.slug} className="flex gap-4 rounded-2xl border border-white/10 bg-noche-800 p-4">
                  <Icono nombre={c.icono} tam={72} className="h-[72px] w-[72px] shrink-0" />
                  <div className="min-w-0">
                    <p className="font-extrabold leading-snug">{c.titulo}</p>
                    <p className="mt-1 text-xs text-white/65">
                      {c.modulos.length} módulos · {leccionesCurso(c)} lecciones{c.kit ? " · con kit" : ""}
                    </p>
                    <p className="mt-2 font-black text-cian">{pesos(precioCurso(c))}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {/* Bloqueo */}
      <section className="border-t border-white/10 py-12">
        <div className="flex items-start gap-4">
          <Icono nombre="candado" tam={80} className="hidden sm:block" />
          <Titulo etiqueta="Módulos bloqueados" texto="El estudiante ve todo el curso desde el primer día, pero solo puede abrir lo que ya pagó.">
            Con candado hasta que se paga
          </Titulo>
        </div>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <ul className="space-y-2.5">
            {[
              { estado: "Vista previa", color: "text-cian border-cian/40 bg-cian/10", titulo: "Lección de muestra", texto: "Abierta para todos. Sirve para decidir si el curso es para ti." },
              { estado: "Pagado", color: "text-emerald-300 border-emerald-300/40 bg-emerald-300/10", titulo: "Módulo desbloqueado", texto: "Videos, guías y ejercicios disponibles, sin límite de veces." },
              { estado: "Bloqueado", color: "text-white/70 border-white/25 bg-white/5", titulo: "Módulo con candado", texto: "Se ven el título, las lecciones y el precio. El botón dice «Desbloquear»." },
            ].map((f) => (
              <li key={f.estado} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-noche-800 p-4">
                <span className={`w-28 shrink-0 rounded-full border px-3 py-1 text-center text-xs font-bold ${f.color}`}>{f.estado}</span>
                <div>
                  <p className="font-extrabold">{f.titulo}</p>
                  <p className="text-sm text-white/70">{f.texto}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="rounded-2xl border border-white/10 bg-noche-800 p-5">
            <h3 className="font-extrabold">Las reglas</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-white/80">
              <li>• Se puede pagar el <b>curso completo</b> o <b>módulo por módulo</b>, siempre desde la wallet.</li>
              <li>• El pago descuenta el saldo y abre el módulo en el mismo instante.</li>
              <li>• Si el saldo no alcanza, no se abre nada: aparece cuánto falta y el botón de recarga.</li>
              <li>• El bloqueo lo decide el servidor: el video de un módulo sin pagar nunca se envía al navegador.</li>
              <li>• Cada video se entrega con un enlace temporal a nombre del estudiante; no queda un enlace para compartir.</li>
              <li>• El kit de práctica se paga aparte dentro del curso y se despacha cuando queda pagado.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Videos */}
      <section className="border-t border-white/10 py-12">
        <Titulo etiqueta="Cómo se montan los cursos" texto="Todo se hace desde el panel súper admin, sin tocar código.">
          Videos, módulos y precios en cinco pasos
        </Titulo>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {VIDEOS_ADMIN.map((v) => (
            <li key={v.n} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
              <span className="fondo-marca flex h-9 w-9 items-center justify-center rounded-full text-sm font-black">{v.n}</span>
              <h3 className="mt-3 font-extrabold">{v.titulo}</h3>
              <p className="mt-1 text-sm text-white/70">{v.texto}</p>
            </li>
          ))}
        </ol>
        <div className="mt-4 rounded-2xl border border-white/10 bg-noche-800 p-5 text-sm text-white/80">
          <p className="font-extrabold text-white">La estructura de un curso</p>
          <p className="mt-2">
            <b className="text-cian">Curso</b> → <b className="text-cian">Módulos</b> (cada uno con precio) →{" "}
            <b className="text-cian">Lecciones</b> (video + guía + ejercicio) → <b className="text-cian">Examen</b> →{" "}
            <b className="text-cian">Certificado</b>
          </p>
          <p className="mt-2">
            Los videos se guardan en un almacenamiento privado. La plataforma los convierte a varias calidades para que
            carguen bien en celular y solo los reproduce a quien tiene el módulo pagado.
          </p>
        </div>
      </section>

      {/* PSE */}
      <section className="border-t border-white/10 py-12">
        <Titulo etiqueta="Pagos" texto="Las recargas entran por PSE a través de InnovaPay. La academia nunca ve ni guarda datos bancarios.">
          PSE por medio de InnovaPay
        </Titulo>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PSE.map((p, i) => (
            <li key={p.titulo} className="relative rounded-2xl border border-white/10 bg-noche-800 p-4">
              <span className="text-xs font-bold text-cian">Paso {i + 1}</span>
              <h3 className="mt-1 font-extrabold">{p.titulo}</h3>
              <p className="mt-1 text-sm text-white/70">{p.texto}</p>
            </li>
          ))}
        </ol>
        <ul className="mt-4 grid gap-3 text-sm text-white/80 sm:grid-cols-3">
          <li className="rounded-2xl border border-white/10 bg-noche-800 p-4"><b className="text-white">Pago pendiente.</b> Si el banco tarda, la recarga queda «en proceso» y el saldo sube solo cuando se confirma.</li>
          <li className="rounded-2xl border border-white/10 bg-noche-800 p-4"><b className="text-white">Pago rechazado.</b> No se carga nada y el estudiante puede intentar de nuevo.</li>
          <li className="rounded-2xl border border-white/10 bg-noche-800 p-4"><b className="text-white">Todo queda escrito.</b> Cada recarga y cada compra es un movimiento con fecha, valor y referencia.</li>
        </ul>
      </section>

      {/* Laboratorio */}
      <section className="border-t border-white/10 py-12">
        <div className="flex items-start gap-4">
          <Icono nombre="laboratorio" tam={80} className="hidden sm:block" />
          <Titulo etiqueta="El laboratorio" texto="Las herramientas para crear conceptos, campañas y pruebas están dentro de la academia. Cada lección abre la herramienta que toca.">
            Se aprende haciendo, y todo se conecta
          </Titulo>
        </div>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {CADENA.map((c, i) => (
            <li key={c.titulo} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
              <div className="flex items-center justify-between">
                <Icono nombre={c.icono} tam={56} />
                <span className="text-xs font-bold text-white/50">{i + 1} de {CADENA.length}</span>
              </div>
              <h3 className="mt-3 font-extrabold">{c.titulo}</h3>
              <p className="mt-1 text-sm text-white/70">{c.texto}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 rounded-2xl border border-cian/30 bg-cian/5 p-4 text-sm text-white/85">
          Lo que sale de un paso entra al siguiente: el guion alimenta el video, el video alimenta la campaña y la
          campaña le manda clientes al agente. El estudiante ve el recorrido completo, no herramientas sueltas.
        </p>
      </section>

      {/* Paneles */}
      <section className="border-t border-white/10 py-12">
        <Titulo etiqueta="Dos paneles">Uno para aprender, otro para administrar</Titulo>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-noche-800 p-6">
            <h3 className="text-xl font-black">Panel del estudiante</h3>
            <ul className="mt-3 space-y-1.5 text-sm text-white/80">
              <li>• Saldo de la wallet siempre arriba, con el botón de recargar.</li>
              <li>• Mis cursos, con el avance y el botón «Continuar».</li>
              <li>• Catálogo con precios y candados.</li>
              <li>• Movimientos: recargas y compras.</li>
              <li>• Laboratorio y certificados.</li>
            </ul>
            <Link href="/academia/estudiante" className="fondo-marca mt-5 inline-block rounded-xl px-5 py-3 font-bold hover:brightness-110">Abrir la demostración</Link>
          </div>
          <div className="rounded-2xl border border-white/10 bg-noche-800 p-6">
            <h3 className="text-xl font-black">Panel súper admin</h3>
            <ul className="mt-3 space-y-1.5 text-sm text-white/80">
              <li>• Resumen: recargas, ventas y estudiantes activos.</li>
              <li>• Cursos: crear, subir videos, poner precios y publicar.</li>
              <li>• Estudiantes: saldo, cursos y ajustes manuales.</li>
              <li>• Pagos: cada recarga PSE con su estado.</li>
              <li>• Kits: qué hay que despachar y a quién.</li>
            </ul>
            <Link href="/academia/admin" className="mt-5 inline-block rounded-xl border border-white/25 bg-white/5 px-5 py-3 font-bold hover:bg-white/10">Abrir la demostración</Link>
          </div>
        </div>
      </section>

      {/* Fases */}
      <section className="border-t border-white/10 py-12">
        <Titulo etiqueta="Cómo se construye">Cuatro fases</Titulo>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FASES.map((f) => (
            <li key={f.fase} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
              <span className="text-xs font-bold uppercase tracking-widest text-cian">{f.fase}</span>
              <h3 className="mt-1 font-extrabold">{f.titulo}</h3>
              <p className="mt-1 text-sm text-white/70">{f.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Decisiones */}
      <section className="border-t border-white/10 py-12">
        <Titulo etiqueta="Por definir" texto="Con estas respuestas se pasa de la propuesta a la plataforma real.">
          Lo que falta decidir
        </Titulo>
        <ol className="mt-6 space-y-2">
          {DECISIONES.map((d, i) => (
            <li key={d} className="flex gap-3 rounded-2xl border border-white/10 bg-noche-800 p-4 text-sm text-white/85">
              <span className="font-black text-magenta">{i + 1}</span>
              {d}
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
