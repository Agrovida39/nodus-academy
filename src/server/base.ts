// Base de datos de Nodus Academy (Firestore de su propio proyecto de Firebase). Solo el servidor entra aquí, con la
// llave privada del proyecto guardada en el hosting (FIREBASE_SERVICE_ACCOUNT); el navegador nunca toca la base.
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { ErrorAcademia } from "./reglas.ts";

export const PROYECTO = process.env.NODUS_PROJECT_ID || "project-658171035605";

function llavePrivada(): Record<string, string> | null {
  const crudo = (process.env.FIREBASE_SERVICE_ACCOUNT || "").trim();
  if (!crudo) return null;
  try {
    const json = JSON.parse(crudo.startsWith("{") ? crudo : Buffer.from(crudo, "base64").toString("utf8")) as Record<string, string>;
    return json.private_key && json.client_email ? json : null;
  } catch {
    return null;
  }
}

/** ¿El servidor tiene cómo guardar? Sin esto la academia sigue en demostración. */
export const hayBase = () => Boolean(process.env.FIRESTORE_EMULATOR_HOST || llavePrivada());

let db: Firestore | null = null;
export function base(): Firestore {
  if (db) return db;
  const llave = llavePrivada();
  if (!llave && !process.env.FIRESTORE_EMULATOR_HOST) throw new ErrorAcademia("La academia todavía no está conectada a su base de datos.", { code: "sin_base" }, 503);
  const app = getApps()[0] ?? initializeApp(llave ? { credential: cert({ projectId: llave.project_id || PROYECTO, clientEmail: llave.client_email, privateKey: llave.private_key }), projectId: llave.project_id || PROYECTO } : { projectId: PROYECTO });
  const firestore = getFirestore(app);
  // La conexión es una sola para todo el servidor, pero cada ruta puede cargar su propia copia de este archivo: si otra
  // ya la configuró (y la usó), volver a configurarla lanza un error. Ya quedó configurada igual, así que se sigue.
  try {
    firestore.settings({ ignoreUndefinedProperties: true });
  } catch {
    /* ya configurada por otra ruta */
  }
  db = firestore;
  return db;
}
