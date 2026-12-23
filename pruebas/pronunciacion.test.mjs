// La voz dice «Soy Funji» y los subtítulos siguen diciendo «Soy Fungi». Se corre con `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { letrasEscritas, paraVoz } from "../src/server/pronunciacion.ts";

test("la voz lee «Funji» y no toca Fungía ni otras palabras", () => {
  assert.equal(paraVoz("Entra a Soy Fungi y pregúntale a Fungía."), "Entra a Soy Funji y pregúntale a Fungía.");
  assert.equal(paraVoz("fungicultores"), "fungicultores");
});

test("los subtítulos vuelven a la forma escrita, letra por letra", () => {
  const original = "Soy Fungi, hoy.";
  const letras = [...paraVoz(original)];
  assert.deepEqual(letrasEscritas(letras, original), [...original]);
  assert.equal(letrasEscritas(letras, original).length, letras.length);
});

test("si la alineación no corresponde al texto, las letras quedan como llegaron", () => {
  const letras = [..."otra cosa"];
  assert.deepEqual(letrasEscritas(letras, "Soy Fungi"), letras);
});
