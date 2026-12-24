import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync } from "node:crypto";
import admin from "firebase-admin";
import pdf from "../api/uploadSongPdfToGithub.js";
import cover from "../api/uploadSongCoverToGithub.js";
import practice from "../api/uploadPracticeGuideToGithub.js";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" } });
const base64 = (s) => Buffer.from(s).toString("base64");
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status });
let uidCounter = 0;
const syntheticToken = "fixture-not-real-token";

function setup(t, { role = "admin", existingGuide = {}, existingSong = {}, missingFile = true } = {}) {
  const originals = new Map();
  const define = (name, value) => {
    originals.set(name, Object.getOwnPropertyDescriptor(admin, name));
    Object.defineProperty(admin, name, { configurable: true, value });
  };
  const envOriginals = {};
  const values = {
    GITHUB_PDF_UPLOAD_TOKEN: undefined,
    GITHUB_PDF_UPLOAD_OWNER: "test-owner",
    GITHUB_PDF_UPLOAD_REPO: "test-repo",
    GITHUB_PDF_UPLOAD_BRANCH: "main",
    GITHUB_PRACTICE_UPLOAD_APP_ID: "123",
    GITHUB_PRACTICE_UPLOAD_INSTALLATION_ID: "456",
    GITHUB_PRACTICE_UPLOAD_PRIVATE_KEY: privateKey,
    GITHUB_PDF_UPLOAD_COMMITTER_NAME: "Legacy Personal User",
    GITHUB_PDF_UPLOAD_COMMITTER_EMAIL: "legacy@example.invalid",
    REQUIRE_APP_CHECK: "false",
    PDF_UPLOAD_ALLOWED_ORIGINS: "https://musica.rocaeternamexico.com.mx"
  };
  for (const [k,v] of Object.entries(values)) {
    envOriginals[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const originalFetch = globalThis.fetch;
  const calls = [];
  const writes = [];
  const tester = "fake-user-" + ++uidCounter;
  const email = "admin@example.invalid";
  define("apps", [{}]);
  define("app", () => ({}));
  define("auth", () => ({ verifyIdToken: async () => ({ uid: tester, email }) }));
  const guideRef = {
    get: async () => ({ exists: !!Object.keys(existingGuide).length, data: () => existingGuide }),
    set: async (data) => writes.push(["guide", data]), delete: async () => writes.push(["deleteGuide"])
  };
  const firestore = () => ({
    doc(path) {
      if (path === "users/" + tester) return { get: async () => ({ data: () => ({ active: true, role, email }) }) };
      assert.equal(path, "songs/test-song");
      return {
        id: "test-song",
        get: async () => ({ exists: true, data: () => ({ title: "Fixture", ...existingSong }) }),
        update: async (data) => writes.push(["song", data]),
        collection: (name) => { assert.equal(name, "practiceGuides"); return { doc: () => guideRef }; }
      };
    },
    collection(name) { assert.equal(name, "auditLogs"); return { add: async (data) => writes.push(["audit", data]) }; }
  });
  firestore.FieldValue = { serverTimestamp: () => "timestamp", delete: () => "deleted" };
  define("firestore", firestore);
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({url, method:opts.method || "GET", body: opts.body ? JSON.parse(opts.body) : null,
      headers: opts.headers});
    if (url.includes("/access_tokens")) {
      assert.deepEqual(calls.at(-1).body, { repositories: ["test-repo"], permissions: { contents: "write" } });
      return json({ token: syntheticToken, expires_at: new Date(Date.now() + 3600_000).toISOString(),
        permissions: { contents: "write", metadata: "read" },
        repositories: [{ full_name: "test-owner/test-repo" }] }, 201);
    }
    assert.equal(opts.headers.Authorization, "Bearer " + syntheticToken);
    if (url === "https://api.github.com/installation/repositories") {
      return json({ total_count: 1, repositories: [{ full_name: "test-owner/test-repo" }] });
    }
    assert.match(url, /^https:\/\/api\.github\.com\/repos\/test-owner\/test-repo\/contents\/public\//);
    if (opts.method === "GET") return missingFile ? json({ message: "not found" }, 404) : json({ sha: "old-fixture-sha" });
    assert.equal(calls.at(-1).body.committer, undefined, "Los commits se atribuyen a la App, no al usuario anterior");
    return json({ commit: { sha: "fixture-commit" }, content: { sha: "fixture-content" } }, 200);
  };
  t.after(() => {
    for (const [name, d] of originals) { if (d) Object.defineProperty(admin, name, d); else delete admin[name]; }
    for (const [k,v] of Object.entries(envOriginals)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    globalThis.fetch = originalFetch;
  });
  const invoke = async (handler, body, method = "POST", authorized = true) => {
    const result = {};
    const res = {
      setHeader() {},
      status(code) { result.status = code; return this; },
      json(data) { result.data = data; return this; },
      end() { return this; }
    };
    await handler({ method, body,
      headers: { origin:"https://musica.rocaeternamexico.com.mx",
        ...(authorized ? { authorization: "Bearer fixture-firebase-id" } : {}) } }, res);
    return result;
  };
  return { invoke, calls, writes };
}
const songId = "test-song";

test("PDF nuevo sin token personal: GitHub y metadatos usan la App", async (t) => {
  const { invoke, calls, writes } = setup(t);
  const result = await invoke(pdf, { songId, originalFileName:"fixture.pdf", contentType:"application/pdf", fileBase64:base64("%PDF-1.4\nfixture") });
  assert.equal(result.status, 201); assert.equal(result.data.ok, true);
  assert.deepEqual(calls.map(c => c.method), ["POST","GET","PUT"]);
  assert.match(calls[2].url, /public\/pdfs\/fixture.pdf$/);
  assert.equal(writes[0][0], "song"); assert.equal(writes[1][0], "audit");
  assert.equal(JSON.stringify(result).includes(syntheticToken), false);
});

test("PDF existente conserva nombre y SHA", async (t) => {
  const { invoke, calls } = setup(t, { existingSong: { localPdfPath:"/pdfs/existente.pdf" }, missingFile: false });
  const result = await invoke(pdf, { songId, originalFileName:"fixture.pdf", contentType:"application/pdf", fileBase64:base64("%PDF-1.4\nfixture") });
  assert.equal(result.status, 200); assert.match(calls[2].url,/public\/pdfs\/existente.pdf$/);
  assert.equal(calls[2].body.sha,"old-fixture-sha");
});

test("portada nueva y eliminación: credencial de App, no PAT", async (t) => {
  const { invoke, calls, writes } = setup(t, { existingSong: { coverImagePath:"/covers/fixture.webp" }, missingFile: false });
  const result = await invoke(cover, { songId, contentType:"image/webp", fileBase64:base64("RIFF1234WEBPfixture") });
  assert.equal(result.status, 200);
  const deletion = await invoke(cover, { songId, mode:"delete" }, "DELETE");
  assert.equal(deletion.status,200); assert.equal(deletion.data.deleted,true);
  assert.deepEqual(calls.map(c => c.method), ["POST","GET","PUT","POST","GET","DELETE"]);
  assert.equal(writes.filter(w=>w[0]==="song").length,2);
});

test("ruta directa de guía: se prepara solo el permiso de subida, no se inventa ni guarda audio", async (t) => {
  const { invoke, calls, writes } = setup(t);
  const r = await invoke(practice, {songId, guideId:"test-guide", mode:"direct_upload_init", mimeType:"audio/mpeg", fileName:"fixture.mp3", sizeBytes:5_000_000, title:"Fixture"});
  assert.equal(r.status,200); assert.equal(r.data.mode,"direct_upload");
  assert.equal(r.data.upload.token,syntheticToken); assert.equal(r.data.upload.repo,"test-repo");
  assert.equal(calls.length,1); assert.equal(writes.length,0);
});

test("eliminar guía con App y mismo path, sin token personal", async (t) => {
  const { invoke, calls, writes } = setup(t,{existingGuide:{storagePath:"public/practice-guides/test-song/existing.mp3"},missingFile:false});
  const r=await invoke(practice,{songId,guideId:"test-guide"},"DELETE");
  assert.equal(r.status,200);assert.equal(r.data.deleted,true);
  assert.deepEqual(calls.map(c=>c.method),["POST","GET","DELETE"]);assert.equal(writes[0][0],"deleteGuide");
});

test("diagnóstico admin exitoso no escribe ningún documento ni devuelve credenciales", async(t)=>{
  const {invoke,calls,writes}=setup(t);
  const r=await invoke(pdf,{mode:"check_connection"});
  assert.equal(r.status,200); assert.equal(r.data.ok,true);
  assert.equal(calls.length,2);assert.equal(writes.length,0);
  assert.equal(JSON.stringify(r).includes(syntheticToken),false);
});

test("editor y sesión ausente no pueden comprobar ni emitir credenciales", async(t)=>{
  const {invoke,calls,writes}=setup(t,{role:"editor"});
  const r=await invoke(pdf,{mode:"check_connection"});assert.equal(r.status,403);
  const r2=await invoke(pdf,{mode:"check_connection"},"POST",false);assert.equal(r2.status,401);
  assert.equal(calls.length,0);assert.equal(writes.length,0);
});
