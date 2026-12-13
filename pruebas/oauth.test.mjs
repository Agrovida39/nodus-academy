// Inicio de sesión del conector de Claude (OAuth 2.1 + PKCE) contra el emulador de Firestore. Se corre con `npm test`.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { before, test } from "node:test";
import { base } from "../src/server/base.ts";
import { comprobarLlave, listarLlaves } from "../src/server/llaves.ts";
import { autorizar, registrarCliente, retornoPermitido, token, verCliente } from "../src/server/oauth.ts";

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "estas pruebas solo corren contra el emulador");
const db = base();
const RETORNO = "https://claude.ai/api/mcp/auth_callback";
const pkce = () => {
  const verificador = randomBytes(32).toString("base64url");
  return { verificador, reto: createHash("sha256").update(verificador).digest("base64url") };
};
const pedir = (cliente, reto, extra = {}) => ({ response_type: "code", client_id: cliente, redirect_uri: RETORNO, code_challenge: reto, code_challenge_method: "S256", state: "abc", ...extra });
const codigoDe = (redirect) => new URL(redirect).searchParams.get("code");

before(async () => {
  for (const col of ["oauth_clientes", "oauth_codigos", "llaves_claude"]) await db.recursiveDelete(db.collection(col));
});

test("solo se vuelve a la app de Claude o a Claude Code en el mismo computador", () => {
  assert.ok(retornoPermitido(RETORNO));
  assert.ok(retornoPermitido("https://claude.com/api/mcp/auth_callback"));
  assert.ok(retornoPermitido("http://localhost:33418/callback"));
  assert.ok(!retornoPermitido("https://claude.ai.evil.com/callback"));
  assert.ok(!retornoPermitido("http://claude.ai/callback"), "claude.ai solo por https");
  assert.ok(!retornoPermitido("https://evil.com/?x=claude.ai"));
});

test("registro, permiso y llave: el código es de un solo uso y exige el verificador PKCE", async () => {
  await assert.rejects(registrarCliente(db, { redirect_uris: ["https://evil.com/cb"] }), /solo se conecta con Claude/);
  const c = await registrarCliente(db, { client_name: "Claude", redirect_uris: [RETORNO] });
  assert.match(c.client_id, /^ncl_/);
  assert.deepEqual(await verCliente(db, c.client_id, RETORNO), { id: c.client_id, nombre: "Claude", regresaA: "claude.ai" });
  await assert.rejects(verCliente(db, c.client_id, "https://claude.ai/otra"), /no coincide/);
  await assert.rejects(autorizar(db, "admin", pedir(c.client_id, "corto")), /PKCE/);

  const { verificador, reto } = pkce();
  const r = await autorizar(db, "admin", pedir(c.client_id, reto));
  const u = new URL(r.redirect);
  assert.equal(u.origin + u.pathname, RETORNO);
  assert.equal(u.searchParams.get("state"), "abc");
  const code = codigoDe(r.redirect);
  await assert.rejects(token(db, { grant_type: "authorization_code", code, code_verifier: pkce().verificador, client_id: c.client_id, redirect_uri: RETORNO }), /PKCE no coincide/);
  await assert.rejects(token(db, { grant_type: "authorization_code", code, code_verifier: verificador, client_id: c.client_id, redirect_uri: RETORNO }), /venció o ya se usó/, "un intento fallido gasta el código");

  const r2 = await autorizar(db, "admin", pedir(c.client_id, reto));
  await assert.rejects(token(db, { grant_type: "authorization_code", code: codigoDe(r2.redirect), code_verifier: verificador, client_id: "ncl_otra", redirect_uri: RETORNO }), /de otra app/);
  const r3 = await autorizar(db, "admin", pedir(c.client_id, reto));
  const t = await token(db, { grant_type: "authorization_code", code: codigoDe(r3.redirect), code_verifier: verificador, client_id: c.client_id, redirect_uri: RETORNO });
  assert.equal(t.token_type, "Bearer");
  assert.ok(await comprobarLlave(db, t.access_token), "la llave entregada abre el conector");

  // Volver a conectar la misma app revoca la llave anterior.
  const r4 = await autorizar(db, "admin", pedir(c.client_id, reto));
  const t2 = await token(db, { grant_type: "authorization_code", code: codigoDe(r4.redirect), code_verifier: verificador, client_id: c.client_id, redirect_uri: RETORNO });
  assert.equal(await comprobarLlave(db, t.access_token), null);
  assert.ok(await comprobarLlave(db, t2.access_token));
  assert.equal((await listarLlaves(db)).filter((l) => !l.revocadaMs && l.cliente === c.client_id).length, 1);
});
