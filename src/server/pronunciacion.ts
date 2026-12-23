// Cómo debe decir la voz algunas marcas. La voz se graba con la forma «hablada» y los subtítulos siguen mostrando la
// forma escrita: cada cambio tiene el mismo largo, así el tiempo de cada letra que devuelve ElevenLabs sigue sirviendo.
//
//   «Soy Fungi» se dice «Soy Funji» (la «gi» final suena como «ji»). Lo pidió la dueña de la marca.

const CAMBIOS: [RegExp, string][] = [[/\bFungi\b/g, "Funji"]];

/** El texto tal como lo debe leer la voz. */
export function paraVoz(texto: string): string {
  return CAMBIOS.reduce((t, [patron, dicho]) => t.replace(patron, dicho), texto);
}

/**
 * Devuelve las letras de la alineación con la forma escrita (para los subtítulos). Si la alineación no corresponde
 * letra por letra al texto hablado, las deja como llegaron.
 */
export function letrasEscritas(letras: string[], original: string): string[] {
  if (letras.join("") !== paraVoz(original)) return letras;
  let i = 0;
  return letras.map((c) => {
    const escrita = original.slice(i, i + c.length);
    i += c.length;
    return escrita;
  });
}
