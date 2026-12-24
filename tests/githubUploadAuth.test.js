import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync, verify } from "node:crypto";
import {
  checkGithubUploadConnection,
  createGithubAppUploadToken,
  getServerUploadToken
} from "../server/githubUploadAuth.js";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" }
});
const config = () => ({ owner: "test-owner", repo: "test-repo" });
const now = 1_800_000_000;
const expiration = new Date((now + 3600) * 1000).toISOString();
// Solo credenciales sintéticas: deliberadamente no se configura un PAT.
const env = {
  GITHUB_PRACTICE_UPLOAD_APP_ID: "123",
  GITHUB_PRACTICE_UPLOAD_INSTALLATION_ID: "456",
  GITHUB_PRACTICE_UPLOAD_PRIVATE_KEY: privateKey.replace(/\n/g, "\\n")
};
const response = (payload, status = 201) => new Response(JSON.stringify(payload), { status });
const validPayload = (token = "synthetic-installation-token") => ({
  token,
  expires_at: expiration,
  permissions: { contents: "write", metadata: "read" },
  repositories: [{ full_name: "test-owner/test-repo" }]
});

test("firma JWT de App y limita el token a un repositorio y permisos contents:write", async () => {
  const result = await createGithubAppUploadToken(config(), { env, now, fetchImpl: async (url, opts) => {
    assert.equal(url, "https://api.github.com/app/installations/456/access_tokens");
    assert.equal(opts.method, "POST");
    assert.deepEqual(JSON.parse(opts.body), { repositories: ["test-repo"], permissions: { contents: "write" } });
    const [head, claims, sig] = opts.headers.Authorization.slice(7).split(".");
    assert.deepEqual(JSON.parse(Buffer.from(head, "base64url")), { alg: "RS256", typ: "JWT" });
    assert.deepEqual(JSON.parse(Buffer.from(claims, "base64url")), { iat: now - 60, exp: now + 540, iss: "123" });
    assert.equal(verify("RSA-SHA256", Buffer.from(head + "." + claims), publicKey, Buffer.from(sig, "base64url")), true);
    return response(validPayload());
  }});
  assert.equal(result.token, "synthetic-installation-token");
  assert.equal(result.expiresAt, expiration);
});

test("compartir solo la credencial de la misma petición y emitir una distinta para el cliente", async () => {
  let count = 0;
  const options = { env, now, fetchImpl: async () => response(validPayload("t" + ++count)) };
  const request = config();
  assert.deepEqual(await Promise.all([getServerUploadToken(request, options), getServerUploadToken(request, options)]), ["t1", "t1"]);
  assert.equal(await getServerUploadToken(config(), options), "t2");
  assert.equal((await createGithubAppUploadToken(request, options)).token, "t3");
});

test("error de App incompleta antes de enviar una solicitud", async () => {
  await assert.rejects(createGithubAppUploadToken(config(), {
    env: { GITHUB_PDF_UPLOAD_TOKEN: "old-expired-token" }, now,
    fetchImpl: async () => { assert.fail("No debe intentar utilizar el PAT viejo"); }
  }), { code: "GITHUB_APP_NOT_CONFIGURED", status: 503 });
});

test("error seguro ante credencial rechazada y sin fuga de respuesta", async () => {
  await assert.rejects(createGithubAppUploadToken(config(), {
    env, now, fetchImpl: async () => response({ message: "internal-data-test", token: "secret-test" }, 401)
  }), (err) => err.code === "GITHUB_APP_TOKEN_FAILED" && err.status === 503 &&
    !err.message.includes("secret-test") && !err.message.includes("internal-data-test"));
});

test("rechaza token de otro repositorio, permisos insuficientes o expiración inválida", async () => {
  for (const payload of [
    { ...validPayload(), repositories: [{ full_name: "different-owner/test-repo" }] },
    { ...validPayload(), repositories: [{ full_name: "test-owner/test-repo" }, { full_name: "test-owner/extra" }] },
    { ...validPayload(), permissions: { contents: "read" } },
    { ...validPayload(), expires_at: new Date(0).toISOString() },
    null
  ]) {
    await assert.rejects(createGithubAppUploadToken(config(), { env, now, fetchImpl: async () => response(payload) }), { code: "GITHUB_APP_TOKEN_FAILED" });
  }
});

test("comprobación de conexión: solo consulta la instalación, devuelve un mensaje sin credenciales", async () => {
  const calls = [];
  const result = await checkGithubUploadConnection(config(), {
    env, now,
    fetchImpl: async (url, opts) => {
      calls.push([url, opts.method || "GET"]);
      if (calls.length === 1) return response(validPayload("not-for-client"));
      assert.equal(opts.headers.Authorization, "Bearer not-for-client");
      return response({ total_count: 1, repositories: [{ full_name: "test-owner/test-repo" }] }, 200);
    }
  });
  assert.equal(result.ok, true);
  assert.equal(JSON.stringify(result).includes("not-for-client"), false);
  assert.deepEqual(calls, [
    ["https://api.github.com/app/installations/456/access_tokens", "POST"],
    ["https://api.github.com/installation/repositories", "GET"]
  ]);
});

test("comprobación rechaza una instalación distinta sin modificar nada", async () => {
  let count = 0;
  await assert.rejects(checkGithubUploadConnection(config(), {
    env, now, fetchImpl: async () => ++count === 1 ? response(validPayload()) :
      response({ total_count: 1, repositories: [{ full_name: "other-owner/test-repo" }] }, 200)
  }), { code: "GITHUB_APP_TOKEN_FAILED" });
  assert.equal(count, 2);
});

test("vuelve a solicitar credencial si falla una petición, sin almacenar fallos", async () => {
  let count = 0;
  const request = config();
  const options = { env, now, fetchImpl: async () => ++count === 1 ?
    response({ message: "test" }, 503) : response(validPayload("recovered")) };
  await assert.rejects(getServerUploadToken(request, options), { code: "GITHUB_APP_TOKEN_FAILED" });
  assert.equal(await getServerUploadToken(request, options), "recovered");
  assert.equal(count, 2);
});
