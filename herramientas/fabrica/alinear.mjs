// Alinea el guion escrito con lo que de verdad se oye en la voz (palabras con tiempo, de Whisper). Así la pizarra
// usa el texto exacto del guion, con el tiempo real de cada palabra.

const norm = (w) =>
  String(w)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]/g, "");

/**
 * Distancia de edición por palabras entre el guion y lo oído. Cada palabra del guion queda con el tiempo de su pareja;
 * las que no tienen pareja toman el tiempo entre sus vecinas. `oido`: [{ p, i, f }] (palabra, inicio, fin).
 */
export function alinear(guion, oido) {
  const a = guion.match(/\S+/g) ?? [];
  const b = oido ?? [];
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) dp[i][j] = Math.min(dp[i - 1][j - 1] + (norm(a[i - 1]) === norm(b[j - 1].p) ? 0 : 1), dp[i - 1][j] + 1, dp[i][j - 1] + 1);
  const pareja = Array(n).fill(null);
  let iguales = 0;
  for (let i = n, j = m; i > 0 && j > 0; ) {
    const eq = norm(a[i - 1]) === norm(b[j - 1].p);
    if (dp[i][j] === dp[i - 1][j - 1] + (eq ? 0 : 1)) {
      pareja[i - 1] = b[j - 1];
      if (eq) iguales++;
      i--;
      j--;
    } else if (dp[i][j] === dp[i - 1][j] + 1) i--;
    else j--;
  }
  const palabras = a.map((p, k) => {
    if (pareja[k]) return { p, i: pareja[k].i, f: pareja[k].f };
    const antes = pareja.slice(0, k).reverse().find(Boolean);
    const despues = pareja.slice(k + 1).find(Boolean);
    const i = antes ? antes.f : 0;
    const f = despues ? despues.i : i + 0.3;
    return { p, i, f: Math.max(i + 0.05, f) };
  });
  // Los tiempos nunca retroceden.
  for (let k = 1; k < palabras.length; k++) if (palabras[k].i < palabras[k - 1].i) palabras[k].i = palabras[k - 1].i;
  for (const w of palabras) if (w.f < w.i) w.f = w.i + 0.05;
  return { palabras, puntaje: n ? iguales / n : 0 };
}

/** Pasa de tiempos por palabra a tiempos por letra (el formato que lee la pizarra). */
export function letrasDePalabras(texto, palabras) {
  const letras = [...texto];
  const inicio = Array(letras.length).fill(0);
  const fin = Array(letras.length).fill(0);
  // Posición (en letras, no en bytes) de cada palabra del guion.
  const pos = [];
  let k = 0;
  let dentro = false;
  letras.forEach((c, i) => {
    if (/\s/.test(c)) dentro = false;
    else if (!dentro) {
      dentro = true;
      pos.push(i);
    }
  });
  let ultimo = 0;
  letras.forEach((c, i) => {
    if (k + 1 < pos.length && i >= pos[k + 1]) k++;
    const w = palabras[k];
    if (!w || /\s/.test(c) || i < pos[k]) {
      inicio[i] = fin[i] = ultimo;
      return;
    }
    const largo = (pos[k + 1] ?? letras.length) - pos[k];
    const d = (w.f - w.i) / Math.max(1, largo);
    inicio[i] = w.i + (i - pos[k]) * d;
    fin[i] = inicio[i] + d;
    ultimo = fin[i];
  });
  return { letras, inicio, fin };
}
