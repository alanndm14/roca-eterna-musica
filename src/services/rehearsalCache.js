import { resolveSongLocalPdfUrl } from "./songUtils.js";

export const pdfCacheName = "roca-eterna-musica-scores-v1";
const pending = new Map();
const checked = new Map();
const files = new Map();
export const shelfKey = uid=>"roca:offline-services:"+uid;

export function scoreUrl(song) {
  const source = resolveSongLocalPdfUrl(song) || song.previewUrl || song.pdfUrl;
  if (!source) return "";
  try {
    const url = new URL(source,location.href);
    if (url.origin!==location.origin || !/\.pdf$/i.test(url.pathname)) return "";
    url.hash="";
    return url.href;
  } catch { return ""; }
}

export async function cachedScore(url) {
  try { return await (await caches.open(pdfCacheName)).match(url); }
  catch { return null; }
}

export async function downloadCachedScore(url,title="Partitura") {
  const response=await cachedScore(url);
  if (!response) throw Error("PDF no guardado");
  const blob=await response.blob();
  const name=String(title || "Partitura").replace(/[\\/:*?"<>|]/g,"-").trim() || "Partitura";
  const href=URL.createObjectURL(blob);
  const anchor=document.createElement("a");
  anchor.href=href;
  anchor.download=/\.pdf$/i.test(name) ? name : name+".pdf";
  document.body.append(anchor);
  try {anchor.click();}
  finally {anchor.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);}
}

async function retrieve(url,refresh) {
  const cached = await cachedScore(url);
  if (cached && (!refresh || !navigator.onLine || Date.now()-(checked.get(url)||0)<60000))
    return cached.blob();
  try {
    if (!navigator.onLine) throw Error("Sin conexión");
    const headers = {};
    const etag=cached?.headers.get("etag");
    const modified=cached?.headers.get("last-modified");
    if (etag) headers["If-None-Match"]=etag;
    else if (modified) headers["If-Modified-Since"]=modified;
    const response=await fetch(url,{cache:"no-cache",headers,signal:AbortSignal.timeout?.(20000)});
    if (response.status===304 && cached) {
      checked.set(url,Date.now());
      return cached.blob();
    }
    if (!response.ok) throw Error("PDF no disponible");
    const blob=await response.blob();
    if (!(await blob.slice(0,1024).text()).includes("%PDF-") ||
        !(await blob.slice(-2048).text()).includes("%%EOF")) throw Error("PDF incompleto");
    try {
      const cache=await caches.open(pdfCacheName);
      const metadata=new Headers({"Content-Type":"application/pdf"});
      for (const h of ["etag","last-modified"]) if (response.headers.has(h)) metadata.set(h,response.headers.get(h));
      await cache.put(url,new Response(blob,{headers:metadata}));
      checked.set(url,Date.now());
    } catch { /* Storage may be disabled. Still allow online reading. */ }
    return blob;
  } catch (error) {
    if (cached) return cached.blob();
    if (files.has(url)) return files.get(url);
    throw error;
  }
}

export function scoreBlob(url,refresh=false) {
  if (pending.has(url)) return pending.get(url);
  if (!refresh && files.has(url)) return Promise.resolve(files.get(url));
  const task=retrieve(url,refresh).then(blob=>{
    files.set(url,blob);
    if (files.size>12) files.delete(files.keys().next().value);
    return blob;
  }).finally(()=>pending.delete(url));
  pending.set(url,task);
  return task;
}

export function readShelf(uid) {
  try {
    const data=JSON.parse(localStorage.getItem(shelfKey(uid)));
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}
export function forgetShelf(uid) {
  try { localStorage.removeItem(shelfKey(uid)); } catch { /* unavailable */ }
}

export function snapshotService(schedule,songs,showKey,label,storageKey) {
  return {
    id:schedule.id,date:schedule.date,time:schedule.time,label,storageKey,showKey,
    notes:schedule.generalNotes || "",
    songs:songs.map(song=>({
      title:song.title,songId:song.songId,notes:song.entry?.notes || song.notes || "",
      ...(showKey ? {mainKey:song.mainKey,capo:song.capo,keyWithCapo:song.keyWithCapo} : {}),
      pdfUrl:scoreUrl(song),full:{lyricsSections:song.full?.lyricsSections || []}
    }))
  };
}
export function saveSnapshot(uid,item) {
  try {
    const others=readShelf(uid).filter(s=>s.id!==item.id);
    localStorage.setItem(shelfKey(uid),JSON.stringify([item,...others].slice(0,12)));
    return true;
  } catch { return false; }
}
