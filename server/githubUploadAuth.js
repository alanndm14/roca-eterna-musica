import crypto from "node:crypto";

const tokenRequestsByConfig = new WeakMap();

function configurationError() {
  const error = new Error("La conexión de archivos de la iglesia no está configurada. Contacta a un administrador.");
  error.status = 503;
  error.code = "GITHUB_APP_NOT_CONFIGURED";
  return error;
}

function connectionError(status = 0) {
  const error = new Error("No se pudo conectar con GitHub para guardar archivos. Intenta de nuevo o revisa la conexión en Configuración.");
  error.status = [401, 403, 404, 422].includes(status) ? 503 : 502;
  error.code = "GITHUB_APP_TOKEN_FAILED";
  return error;
}

function appConfig(env) {
  const appId = String(env.GITHUB_PRACTICE_UPLOAD_APP_ID || env.GITHUB_APP_ID || "").trim();
  const installationId = String(env.GITHUB_PRACTICE_UPLOAD_INSTALLATION_ID || env.GITHUB_APP_INSTALLATION_ID || "").trim();
  const privateKey = String(env.GITHUB_PRACTICE_UPLOAD_PRIVATE_KEY || env.GITHUB_APP_PRIVATE_KEY || "")
    .replace(/\\n/g, "\n");
  if (!appId || !/^\d+$/.test(installationId) || !privateKey.trim()) throw configurationError();
  return { appId, installationId, privateKey };
}

function signJwt(appId, privateKey, now) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iat: now - 60,
    exp: now + 540,
    iss: appId
  })}`;
  return `${unsigned}.${crypto.sign("RSA-SHA256", Buffer.from(unsigned), privateKey).toString("base64url")}`;
}

function repositoryName(config) {
  const owner = String(config?.owner || "").trim();
  const repo = String(config?.repo || "").trim();
  if (!/^[A-Za-z0-9-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    throw configurationError();
  }
  return { owner, repo, fullName: `${owner}/${repo}`.toLowerCase() };
}

function githubHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Roca-Eterna-Musica-Uploader"
  };
}

// El servidor firma un JWT y solicita un token de instalación con autorización
// exclusivamente sobre este repositorio. GitHub lo emite por una hora. No usa PAT.
export async function createGithubAppUploadToken(config, {
  env = process.env,
  fetchImpl = globalThis.fetch,
  now = Math.floor(Date.now() / 1000)
} = {}) {
  const { repo, fullName } = repositoryName(config);
  const { appId, installationId, privateKey } = appConfig(env);
  let jwt;
  try {
    jwt = signJwt(appId, privateKey, now);
  } catch {
    throw configurationError();
  }

  let response;
  try {
    response = await fetchImpl(
      `https://api.github.com/app/installations/${installationId}/access_tokens`,
      {
        method: "POST",
        headers: { ...githubHeaders(jwt), "Content-Type": "application/json" },
        body: JSON.stringify({ repositories: [repo], permissions: { contents: "write" } }),
        signal: AbortSignal.timeout(10000)
      }
    );
  } catch {
    throw connectionError();
  }

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    // Nunca devolver el cuerpo sin filtrar de GitHub; podría contener un secreto.
  }
  if (!response.ok || typeof payload?.token !== "string" || !payload.token ||
      payload.permissions?.contents !== "write") {
    throw connectionError(response.status);
  }
  if (Array.isArray(payload.repositories) &&
      (payload.repositories.length !== 1 ||
       String(payload.repositories[0]?.full_name || "").toLowerCase() !== fullName)) {
    throw connectionError(403);
  }
  const expiresAt = String(payload.expires_at || "");
  if (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= now * 1000) {
    throw connectionError();
  }
  return { token: payload.token, expiresAt };
}

// Solo reutiliza la credencial dentro de una petición del servidor. La inicialización
// de una subida directa emite su propio token independiente para el cliente.
export async function getServerUploadToken(config, options) {
  let pending = tokenRequestsByConfig.get(config);
  if (!pending) {
    pending = createGithubAppUploadToken(config, options).catch((error) => {
      tokenRequestsByConfig.delete(config);
      throw error;
    });
    tokenRequestsByConfig.set(config, pending);
  }
  return (await pending).token;
}

// Comprobación no destructiva de la instalación, permisos y repositorio exactos.
// No devuelve el token ni modifica archivos, cantos, guías o programaciones.
export async function checkGithubUploadConnection(config, options = {}) {
  const { fullName } = repositoryName(config);
  const token = await getServerUploadToken(config, options);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  let response;
  let payload;
  try {
    response = await fetchImpl("https://api.github.com/installation/repositories", {
      headers: githubHeaders(token),
      signal: AbortSignal.timeout(10000)
    });
    payload = await response.json();
  } catch {
    throw connectionError();
  }
  const repos = payload?.repositories;
  if (!response.ok || payload.total_count !== 1 || !Array.isArray(repos) ||
      repos.length !== 1 || String(repos[0]?.full_name || "").toLowerCase() !== fullName) {
    throw connectionError(response.status || 403);
  }
  return { ok: true, message: "La conexión para PDFs, portadas y audios funciona. No se modificó ningún archivo." };
}
