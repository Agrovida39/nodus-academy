// Reglas puras del wallet y de los cursos.
import assert from "node:assert/strict";
import { test } from "node:test";
import { accesoDe, aConfig, CONFIG_INICIAL, errorRecarga, ErrorAcademia, faltaParaPublicar, incrustar, limpiarCurso, ofertas, planCompra, precioCompleto, SIN_ACCESO } from "../src/server/reglas.ts";
import { firmaValida } from "../src/server/innovapay.ts";
import { createHmac } from "node:crypto";

const L = (id, modulo, gratis = false) => ({ id, modulo, titulo: id, minutos: 10, gratis });
const lecciones = [L("a1", "A", true), L("a2", "A"), L("b1", "B"), L("c1", "C")];
const precios = { A: 50_000, B: 60_000, C: 70_000 };
const plan = (acceso, modulos, precio = 150_000, pr = precios) => planCompra({ titulo: "Curso", precio, lecciones, precios: pr, acceso, modulos });

test("recargas: primera carga, mínimos, miles y topes", () => {
  const c = CONFIG_INICIAL;
  assert.equal(errorRecarga(200_000, true, 0, c), null);
  assert.match(errorRecarga(150_000, true, 0, c), /primera carga es de \$200\.000/);
  assert.equal(errorRecarga(50_000, false, 0, c), null);
  assert.match(errorRecarga(40_000, false, 0, c), /mínima es de \$50\.000/);
  assert.match(errorRecarga(50_500, false, 0, c), /miles de pesos/);
  assert.match(errorRecarga(-5, false, 0, c), /valor en pesos/);
  assert.match(errorRecarga(NaN, false, 0, c), /valor en pesos/);
  assert.match(errorRecarga(21_000_000, false, 0, c), /hasta \$20\.000\.000/);
  assert.match(errorRecarga(1_000_000, false, 29_500_000, c), /hasta \$30\.000\.000 de saldo/);
});

test("configuración: valores raros vuelven a los de fábrica", () => {
  assert.deepEqual(aConfig(null), CONFIG_INICIAL);
  assert.deepEqual(aConfig({ entrada: 5, minRecarga: "x", montos: "no" }), CONFIG_INICIAL);
  const c = aConfig({ entrada: 300_000, minRecarga: 100_000, montos: [50_000, 100_000, 100_000, 400_000] });
  assert.deepEqual(c, { entrada: 300_000, minRecarga: 100_000, montos: [100_000, 400_000] });
  assert.equal(aConfig({ entrada: 20_000, minRecarga: 100_000 }).entrada, 100_000, "la entrada nunca es menor que la recarga mínima");
});

test("compra de un módulo: cobra su precio y guarda sus lecciones", () => {
  const p = plan(SIN_ACCESO, ["B"]);
  assert.deepEqual({ valor: p.valor, modulos: p.modulos, lecciones: p.lecciones, completo: p.completo }, { valor: 60_000, modulos: ["B"], lecciones: ["b1"], completo: false });
  assert.match(p.concepto, /Módulo «B» · Curso/);
});

test("curso completo: nunca cobra más que lo que falta", () => {
  assert.equal(plan(SIN_ACCESO, null).valor, 150_000);
  const conA = accesoDe({ modulos: ["A"], lecciones: ["a1", "a2"], gastado: 50_000 });
  assert.equal(plan(conA, null).valor, 100_000);
  // Módulos sueltos más caros que el curso: completar cuesta lo que falta del curso, no la suma.
  assert.equal(plan(SIN_ACCESO, null, 150_000, { A: 80_000, B: 80_000, C: 80_000 }).valor, 150_000);
  assert.equal(plan(accesoDe({ modulos: ["A", "B"], gastado: 160_000 }), null, 150_000, { A: 80_000, B: 80_000, C: 80_000 }).valor, 0);
  // Un módulo sin precio suelto: completo = precio del curso menos lo gastado.
  assert.equal(plan(conA, null, 150_000, { A: 50_000, B: 60_000 }).valor, 100_000);
});

test("comprar el último módulo deja el curso completo sin cobrar de más", () => {
  const conAB = accesoDe({ modulos: ["A", "B"], gastado: 110_000 });
  const p = plan(conAB, ["C"]);
  assert.equal(p.completo, true);
  assert.equal(p.valor, 40_000, "faltaban $40.000 para el precio del curso, aunque el módulo suelto vale $70.000");
});

test("compras inválidas", () => {
  const completo = accesoDe({ completo: true });
  assert.throws(() => plan(completo, null), /Ya tienes este curso/);
  assert.throws(() => plan(SIN_ACCESO, []), /Elige el módulo/);
  assert.throws(() => plan(SIN_ACCESO, ["Z"]), /no existe/);
  assert.throws(() => plan(accesoDe({ modulos: ["A"] }), ["A"]), /Ya tienes el módulo «A»/);
  assert.throws(() => plan(SIN_ACCESO, ["C"], 150_000, { A: 50_000 }), /solo se desbloquea con el curso completo/);
  assert.throws(() => plan(SIN_ACCESO, null, 0), /gratis/);
  assert.throws(() => plan(SIN_ACCESO, ["Z"]), (e) => e instanceof ErrorAcademia && e.estado === 400, "los errores para la persona son ErrorAcademia");
});

test("ofertas y precio completo", () => {
  const of = ofertas(lecciones, { A: 50_000 }, accesoDe({ modulos: ["A"] }));
  assert.deepEqual(of.map((m) => [m.name, m.lessons, m.minutes, m.price, m.owned]), [["A", 2, 20, 50_000, true], ["B", 1, 10, null, false], ["C", 1, 10, null, false]]);
  assert.equal(precioCompleto(150_000, of, 50_000), 100_000);
  assert.equal(precioCompleto(150_000, of.map((m) => ({ ...m, owned: true })), 0), 0);
});

test("videos: YouTube y Vimeo se incrustan; solo https", () => {
  assert.equal(incrustar("https://youtu.be/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(incrustar("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(incrustar("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(incrustar("https://vimeo.com/123456789"), "https://player.vimeo.com/video/123456789");
  assert.equal(incrustar("https://www.youtube.com/watch?v="), null);
  assert.equal(incrustar("http://youtu.be/dQw4w9WgXcQ"), null);
  assert.equal(incrustar("javascript:alert(1)"), null);
  assert.equal(incrustar(undefined), null);
  assert.equal(incrustar("https://videos.ejemplo.com/clase1.mp4"), "https://videos.ejemplo.com/clase1.mp4");
});

test("editor de cursos: limpia, ordena y dice qué falta para publicar", () => {
  const c = limpiarCurso({
    titulo: "  Crea contenido con IA ", resumen: "Paso a paso", grupo: "Inteligencia artificial", precio: 150000, portada: "/cursos/contenido-ia.webp",
    aliado: { nombre: "Aliado 01", parte: 70 },
    modulos: [{ nombre: "Uno", precio: 50000 }, { nombre: "Dos", precio: null }],
    lecciones: [{ id: "l2", modulo: "Dos", titulo: "B", minutos: 12 }, { id: "l1", modulo: "Uno", titulo: "A", minutos: 10, gratis: true, video: "https://youtu.be/dQw4w9WgXcQ" }],
  });
  assert.equal(c.titulo, "Crea contenido con IA");
  assert.deepEqual(c.modulos, [{ nombre: "Uno", precio: null }, { nombre: "Dos", precio: null }]);
  assert.deepEqual(c.lecciones.map((l) => l.id), ["l1", "l2"], "las lecciones siguen el orden de los módulos");
  assert.deepEqual(c.videos, { l1: "https://youtu.be/dQw4w9WgXcQ" });
  assert.deepEqual(c.aliado, { nombre: "Aliado 01", parte: 70 });
  assert.match(faltaParaPublicar(c)[0], /Falta el enlace de 1 video: «B»/);
  assert.deepEqual(faltaParaPublicar({ ...c, videos: { ...c.videos, l2: "https://youtu.be/dQw4w9WgXcQ" } }), []);
  assert.match(faltaParaPublicar({ ...c, lecciones: [], videos: {} })[0], /al menos un video/);
  const base = { titulo: "Curso", precio: 100000, modulos: [{ nombre: "Uno" }], lecciones: [] };
  assert.throws(() => limpiarCurso({ ...base, titulo: "x" }), /título/);
  assert.throws(() => limpiarCurso({ ...base, precio: 100500 }), /miles de pesos/);
  assert.throws(() => limpiarCurso({ ...base, precio: -1000 }), /miles de pesos/);
  assert.throws(() => limpiarCurso({ ...base, portada: "http://x.co/a.jpg" }), /https/);
  assert.throws(() => limpiarCurso({ ...base, modulos: [{ nombre: "Uno" }, { nombre: "Uno" }] }), /dos módulos/);
  assert.deepEqual(limpiarCurso({ ...base, modulos: [{ nombre: "Uno", precio: 500 }] }).modulos, [{ nombre: "Uno", precio: null }], "el curso se vende completo: el módulo no guarda precio");
  assert.throws(() => limpiarCurso({ ...base, lecciones: [{ id: "a", titulo: "A", modulo: "Otro" }] }), /módulo que no existe/);
  assert.throws(() => limpiarCurso({ ...base, lecciones: [{ id: "a", titulo: "A", modulo: "Uno" }, { id: "a", titulo: "B", modulo: "Uno" }] }), /identificador único/);
  assert.throws(() => limpiarCurso({ ...base, lecciones: [{ id: "a", titulo: "A", modulo: "Uno", video: "ftp://x" }] }), /no es válido/);
  assert.throws(() => limpiarCurso({ ...base, aliado: { nombre: "Z", parte: 130 } }), /porcentaje/);
});

test("aviso de InnovaPay: solo vale con la firma del secreto", () => {
  const cuerpo = JSON.stringify({ type: "charge.paid", reference: "nd-1" });
  const firma = `sha256=${createHmac("sha256", "secreto").update(cuerpo).digest("hex")}`;
  assert.equal(firmaValida(cuerpo, firma, "secreto"), true);
  assert.equal(firmaValida(cuerpo + " ", firma, "secreto"), false);
  assert.equal(firmaValida(cuerpo, firma, "otro"), false);
  assert.equal(firmaValida(cuerpo, null, "secreto"), false);
  assert.equal(firmaValida(cuerpo, firma, ""), false, "sin secreto configurado no se acepta ningún aviso");
  assert.equal(firmaValida(cuerpo, "sha256=abc", "secreto"), false);
});
