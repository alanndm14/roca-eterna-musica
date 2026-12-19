export const REVIEW_STATUSES = ["pendiente", "en revisión", "completado"];
export const SONG_FORMATS = ["texto", "imagen", "pdf", "otro"];
export function songCategory(value) {
  const name = String(value || "").trim();
  return !name || name.toLowerCase() === "normal" ? "Normal" : name;
}

export function countSongThemes(songs) {
  const counts = new Map();
  for (const song of songs) {
    const seen = new Set();
    for (const theme of [song.mainTheme, ...(song.otherThemes || []), ...(song.tags || [])]) {
      const name = normalizeThemeName(theme);
      const key = canonicalThemeKey(name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      counts.set(key, { name, count: (counts.get(key)?.count || 0) + 1 });
    }
  }
  return counts;
}

export const SONG_CATEGORIES = ["Normal", "navidad", "himno", "especial", "santa cena", "jóvenes", "otro"];

export function getSongCategoryOptions(settings = {}, songs = [], current = "") {
  const savedOptions = Array.isArray(settings.songCategoryOptions)
    ? settings.songCategoryOptions.map((value) => String(value || "").trim()).filter(Boolean)
    : [];
  const configured = savedOptions.length ? savedOptions : SONG_CATEGORIES;
  return [...new Set([
    ...configured,
    ...(Array.isArray(songs) ? songs.map((song) => String(song?.category || "").trim()).filter(Boolean) : []),
    String(current || "").trim()
  ].filter(Boolean).map(songCategory))];
}

const sharpNotes = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const flatNotes = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const aliases = {
  C: 0,
  "C#": 1,
  DB: 1,
  D: 2,
  "D#": 3,
  EB: 3,
  E: 4,
  F: 5,
  "F#": 6,
  GB: 6,
  G: 7,
  "G#": 8,
  AB: 8,
  A: 9,
  "A#": 10,
  BB: 10,
  B: 11
};

const canonicalThemeNames = {
  adoracion: "adoración",
  senorio: "señorío",
  redencion: "redención",
  mision: "misión",
  oracion: "oración",
  acciondegracias: "gratitud",
  agradecimiento: "gratitud"
};

export const BASIC_KEYS = ["", "C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B"];

export function stripAccents(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function normalizeSearchText(value = "") {
  return stripAccents(value)
    .toLowerCase()
    .replace(/[^a-z0-9#\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalThemeKey(value = "") {
  return stripAccents(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^a-z0-9ñ\s]/g, "")
    .replace(/\s/g, "");
}

export function normalizeThemeName(value = "") {
  const clean = String(value || "").trim().replace(/\s+/g, " ");
  if (!clean) return "";
  const key = canonicalThemeKey(clean);
  return canonicalThemeNames[key] || clean.toLowerCase();
}

export function transposeKey(key, steps = 0, preference = "sharps") {
  if (!key) return "";
  const normalized = String(key).trim().replace("♯", "#").replace("♭", "b");
  const index = aliases[normalized.toUpperCase()];
  if (index === undefined) return normalized;
  const next = (index + Number(steps || 0) + 120) % 12;
  return preference === "flats" ? flatNotes[next] : sharpNotes[next];
}

export function calculateKeyWithCapo(mainKey, capo = 0, preference = "sharps") {
  if (!mainKey) return "";
  return transposeKey(mainKey, Number(capo || 0), preference);
}

export function normalizeDrivePdfUrl(url = "") {
  const value = String(url || "").trim();
  if (!value) return "";
  const patterns = [
    /drive\.google\.com\/file\/d\/([^/]+)/,
    /drive\.google\.com\/open\?id=([^&]+)/,
    /drive\.google\.com\/uc\?id=([^&]+)/
  ];
  const match = patterns.map((pattern) => value.match(pattern)).find(Boolean);
  return match?.[1] ? `https://drive.google.com/file/d/${match[1]}/preview` : value;
}

function encodePublicPath(path = "") {
  return String(path)
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")
    .replace(/%25/g, "%");
}

function normalizeInstitutionalLogoSource(path = "") {
  const value = String(path || "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const normalizedPath = normalizeInstitutionalLogoSource(url.pathname);
      if (normalizedPath && normalizedPath !== url.pathname) {
        const nextPath = normalizePublicAssetPath(normalizedPath);
        return `${url.origin}${nextPath}`;
      }
    } catch {
      return value;
    }
    return value;
  }
  const comparable = value
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^public\//i, "")
    .replace(/^roca-eterna-musica\//i, "")
    .toLowerCase();
  if (
    comparable === "icons/logo modo claro.png"
    || comparable === "icons/logo%20modo%20claro.png"
  ) return "icons/roca-eterna-logo-light.png";
  if (
    comparable === "icons/logo modo oscuro.png"
    || comparable === "icons/logo%20modo%20oscuro.png"
    || comparable === "icons/cropped-logo-ibre-5-1.png"
  ) return "icons/roca-eterna-logo-dark.png";
  if (comparable === "icons/icon-192.png" || comparable === "icons/icon-512.png") return "icons/pwa-192.png";
  return value;
}

export function normalizePublicAssetPath(path = "") {
  const value = normalizeInstitutionalLogoSource(path);
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base === "/" ? "/" : `/${base.replace(/^\/+|\/+$/g, "")}/`;
  let cleanPath = value
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^public\//i, "");
  const baseWithoutSlash = cleanBase.replace(/^\/+|\/+$/g, "");

  if (baseWithoutSlash && cleanPath === baseWithoutSlash) return cleanBase;
  if (baseWithoutSlash && cleanPath.startsWith(`${baseWithoutSlash}/`)) {
    cleanPath = cleanPath.slice(baseWithoutSlash.length + 1);
  }

  return `${cleanBase}${encodePublicPath(cleanPath)}`.replace(/\/{2,}/g, "/");
}

export function resolvePublicAssetUrl(path = "") {
  const value = normalizeInstitutionalLogoSource(path);
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  const normalizedPath = normalizePublicAssetPath(value);
  const origin = typeof window !== "undefined" && window.location?.origin ? window.location.origin : "";
  return origin ? `${origin}${normalizedPath}` : normalizedPath;
}

export function resolvePublicPdfPath(path = "", version = "") {
  const resolved = resolvePublicAssetUrl(path);
  if (!resolved || version === "" || version === null || version === undefined) return resolved;
  const separator = resolved.includes("?") ? "&" : "?";
  return `${resolved}${separator}v=${encodeURIComponent(String(version))}`;
}

export function resolveSongLocalPdfUrl(song = {}) {
  return resolvePublicPdfPath(song.localPdfPath || song.pdfLocalPath || "", song.pdfVersion || "");
}

export function resolvePublicAssetPath(path = "") {
  return resolvePublicAssetUrl(path);
}

export function getEffectiveThemeMode(themeMode = "system") {
  if (themeMode === "light" || themeMode === "dark") return themeMode;
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)")?.matches) return "dark";
  return "light";
}

export function getInstitutionalLogo(settings = {}, fallback = "", themeMode = "system") {
  const effectiveMode = getEffectiveThemeMode(themeMode);
  const modeLogo = effectiveMode === "dark" ? settings.logoDarkUrl : settings.logoLightUrl;
  const oppositeModeLogo = effectiveMode === "dark" ? settings.logoLightUrl : settings.logoDarkUrl;
  const source = modeLogo || oppositeModeLogo || "";
  return resolvePublicAssetPath(source) || fallback;
}

export function resolveAppLogoForNotification(settings = {}, themeMode = "light") {
  return resolvePublicAssetUrl("icons/notification-icon.png");
}

export function shouldInvertInstitutionalLogo(settings = {}, themeMode = "system") {
  return false;
}

export function getSongPdfUrl(song) {
  return song?.pdfPreviewUrl || normalizeDrivePdfUrl(song?.drivePdfUrl) || song?.pdfUrl || song?.chordsUrl || resolveSongLocalPdfUrl(song) || song?.storagePdfUrl || "";
}

export function getSongPreviewUrl(song) {
  return song?.pdfPreviewUrl || normalizeDrivePdfUrl(song?.drivePdfUrl || song?.pdfUrl || song?.chordsUrl) || resolveSongLocalPdfUrl(song) || song?.storagePdfUrl || "";
}

export function getSongYoutubeUrl(song) {
  return song?.youtubeUrl || song?.youTubeUrl || "";
}

export function getSongSpotifyUrl(song) {
  return song?.spotifyUrl || song?.spotify || "";
}

export function getSongExternalChordsUrl(song) {
  return song?.externalChordsUrl || song?.chordsExternalUrl || "";
}

export function normalizeBoolean(value) {
  if (typeof value === "boolean") return value;
  const normalized = stripAccents(value).trim().toLowerCase();
  if (["si", "yes", "true", "1", "x", "cantado"].includes(normalized)) return true;
  if (["no", "false", "0", "pendiente", ""].includes(normalized)) return false;
  return false;
}

export function normalizeReviewStatus(value) {
  const normalized = stripAccents(value).trim().toLowerCase();
  if (["completo", "completado", "done", "listo", "terminado"].includes(normalized)) return "completado";
  if (["revision", "en revision", "review", "revisando"].includes(normalized)) return "en revisión";
  return "pendiente";
}

export function splitThemes(value) {
  if (Array.isArray(value)) return value.map(normalizeThemeName).filter(Boolean);
  return String(value || "")
    .split(/[;,]/)
    .map(normalizeThemeName)
    .filter(Boolean);
}

export function normalizeSong(song = {}, keyPreference = "sharps") {
  const mainTheme = normalizeThemeName(song.mainTheme || song.tema || song.theme || song.tags?.[0] || "");
  const otherThemes = splitThemes(song.otherThemes || song.otros_temas || song.tags?.slice?.(1) || []);
  const tags = [...new Set([mainTheme, ...otherThemes, ...(song.tags || []).map(normalizeThemeName)].filter(Boolean))];
  const drivePdfUrl = song.drivePdfUrl || "";
  const chordsAsPdfFallback = song.externalChordsUrl || song.chordsExternalUrl ? "" : song.chordsUrl || "";
  const pdfUrl = song.pdfUrl || chordsAsPdfFallback || "";
  const pdfPreviewUrl = song.pdfPreviewUrl || normalizeDrivePdfUrl(drivePdfUrl || pdfUrl);
  const capoNumber = song.capo === "" || song.capo === undefined ? 0 : Number(song.capo);
  const capo = Number.isFinite(capoNumber) ? Math.min(Math.max(capoNumber, 0), 12) : 0;
  const keyWithCapo = song.keyWithCapo || calculateKeyWithCapo(song.mainKey, capo, keyPreference);

  return {
    ...song,
    title: song.title || song.nombre || "",
    artistOrSource: song.artistOrSource || song.artist || song.fuente || "",
    category: songCategory(song.category || song.categoria),
    mainTheme,
    otherThemes,
    mainKey: song.mainKey || song.tonalidad || "",
    originalKey: song.originalKey || "",
    originalBpm: Number.isFinite(Number(song.originalBpm || song.tempo)) ? Math.min(240, Math.max(0, Math.round(Number(song.originalBpm || song.tempo)))) : 0,
    timeSignature: ["2/4", "3/4", "4/4", "6/8"].includes(song.timeSignature) ? song.timeSignature : "",
    originalEntryNote: song.originalEntryNote || "",
    churchBpm: Number.isFinite(Number(song.churchBpm)) ? Math.min(240, Math.max(0, Math.round(Number(song.churchBpm)))) : 0,
    churchTimeSignature: ["2/4", "3/4", "4/4", "6/8"].includes(song.churchTimeSignature) ? song.churchTimeSignature : "",
    churchEntryNote: song.churchEntryNote || "",
    capo,
    keyWithCapo,
    hasKeyChange: normalizeBoolean(song.hasKeyChange ?? song.cambio_de_tono),
    format: song.format || song.formato || (pdfUrl || drivePdfUrl ? "pdf" : "texto"),
    pdfUrl,
    drivePdfUrl,
    pdfPreviewUrl,
    localPdfPath: song.localPdfPath || song.pdfLocalPath || song.local_pdf_path || "",
    storagePdfUrl: song.storagePdfUrl || "",
    chordsUrl: song.chordsUrl || pdfUrl,
    externalChordsUrl: song.externalChordsUrl || song.chordsExternalUrl || "",
    coverImagePath: song.coverImagePath || "",
    coverFileName: song.coverFileName || "",
    coverVersion: song.coverVersion || "",
    coverEnabled: song.coverEnabled !== false,
    coverPosition: ["center", "top", "bottom", "left", "right"].includes(song.coverPosition) ? song.coverPosition : "center",
    coverIntensity: song.coverIntensity === "medium" ? "medium" : "subtle",
    coverBackgroundMode: song.coverBackgroundMode === "color" ? "color" : "image",
    coverBackgroundOpacity: Number.isFinite(Number(song.coverBackgroundOpacity))
      ? Math.min(100, Math.max(0, Math.round(Number(song.coverBackgroundOpacity))))
      : 22,
    coverAccentColor: /^#[0-9a-fA-F]{6}$/.test(song.coverAccentColor || "") ? song.coverAccentColor : "",
    coverUpdatedAt: song.coverUpdatedAt || "",
    coverUpdatedBy: song.coverUpdatedBy || "",
    coverUpdatedByName: song.coverUpdatedByName || "",
    youtubeUrl: song.youtubeUrl || song.youTubeUrl || "",
    spotifyUrl: song.spotifyUrl || song.spotify || "",
    musicReviewStatus: normalizeReviewStatus(song.musicReviewStatus || song.revision_musical),
    keynoteReviewStatus: normalizeReviewStatus(song.keynoteReviewStatus || song.revision_keynote),
    pdfReviewStatus: normalizeReviewStatus(song.pdfReviewStatus || song.revision_pdf),
    sungBefore: normalizeBoolean(song.sungBefore ?? song.cantado),
    internalNotes: song.internalNotes || song.comentario || "",
    tags,
    lyricsSections: song.lyricsSections || []
  };
}

export function collectSongThemes(songs = [], configuredThemes = []) {
  const byKey = new Map();
  configuredThemes
    .filter((theme) => theme.active !== false)
    .forEach((theme) => {
      const name = normalizeThemeName(theme.name);
      if (name) byKey.set(canonicalThemeKey(name), name);
    });

  songs.forEach((song) => {
    [song.mainTheme, ...(song.otherThemes || []), ...(song.tags || [])].forEach((theme) => {
      const name = normalizeThemeName(theme);
      if (name) byKey.set(canonicalThemeKey(name), name);
    });
  });

  return [...byKey.values()].filter(Boolean).sort((a, b) => a.localeCompare(b, "es"));
}

export function collectSongKeys(songs = []) {
  const keys = new Set();
  songs.forEach((song) => {
    if (song.mainKey) keys.add(song.mainKey);
    if (song.keyWithCapo) keys.add(song.keyWithCapo);
  });
  return [...keys].sort((a, b) => a.localeCompare(b, "es"));
}
