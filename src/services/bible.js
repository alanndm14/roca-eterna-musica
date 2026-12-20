import { books } from "../data/bibleBooks.js";
import { normalizeSearchText as clean } from "./songUtils.js";

const aliases = [
  "gn gen","ex exo","lv lev","nm num","dt deut","jos","jue","rt ruth",
  "1s 1sam","2s 2sam","1r 1re","2r 2re","1cr 1cron","2cr 2cron","esd","neh","est","jb",
  "salmo sal sl","pr prov","ec ecl","cnt cant","is isa","jer","lm lam","ez ezq","dn dan",
  "os","jl","am","abd ab","jon","miq","nah","hab","sof","hag","zac","mal",
  "mt mat","mc mr mar","lc luc","jn jua","hch","ro rom","1co 1cor","2co 2cor",
  "gal ga","ef","fil flp","col","1ts 1tes","2ts 2tes","1ti 1tim","2ti 2tim",
  "tit","flm","heb he","stg","1p 1pe","2p 2pe","1jn","2jn","3jn","jud","ap apoc"
];
const ids = new Map();
books.forEach((name,i) => {
  for (const alias of [clean(name).replaceAll(" ",""), ...aliases[i].split(" ")]) ids.set(alias,i+1);
});
ids.set("cantardeloscantares",22);
ids.set("hechosdelosapostoles",44);
const invalid = "Revisa la cita. Ejemplo: 1 Juan 4:7-12.";

export function parseReference(input) {
  const value = input.trim().replace(/[–—]/g,"-");
  const m = value.match(/^((?:[123]\s*)?[\p{L} .]+?)\s*\.?\s*(\d+)(.*)$/u);
  if (!m) return null;
  const id = ids.get(clean(m[1]).replaceAll(" ",""));
  if (!id) return /:\s*\d/.test(value) ? {error:invalid} : null;
  const range = m[3].match(/^\s*(?::\s*(\d+))?\s*(?:-\s*(?:(\d+)\s*:\s*)?(\d+))?\s*(?:[,;]\s*([\p{L} ][^\d]*))?$/u);
  if (!range) return {error:invalid};
  let chapter = +m[2], verse = range[1] && +range[1];
  if ([31,57,63,64,65].includes(id) && !range[1] && (chapter > 1 || range[3])) {
    verse = chapter;
    chapter = 1;
  }
  if (range[2] && !range[1]) return {error:invalid};
  const last = Number(range[2] ?? (verse == null ? range[3] : undefined) ?? chapter);
  const end = verse == null ? undefined : Number(range[3] ?? verse);
  if (chapter < 1 || last < chapter || verse < 1 || end < 1 || (chapter === last && end < verse)) return {error:invalid};
  const label = books[id-1]+" "+chapter+(verse == null ? "" : ":"+verse)+
    (last !== chapter ? "-"+last+(end == null ? "" : ":"+end) : end !== verse ? "-"+end : "");
  return {id,chapter,verse,last,end,label,topic:range[4] || ""};
}

export function readPassage(ref, book) {
  const {chapter,verse,last,end,id,label,topic} = ref;
  if (!book[last-1] || verse > book[chapter-1].length || end > book[last-1].length)
    return {error:"Ese capítulo o versículo no existe en "+books[id-1]+" (RV1909)."};
  const parts = [];
  for (let c=chapter;c<=last;c++) {
    const start = c === chapter ? verse ?? 1 : 1;
    const stop = c === last ? end ?? book[c-1].length : book[c-1].length;
    parts.push({id,chapter:c,start,stop,reference:books[id-1]+" "+c+":"+start+"-"+stop, text:book[c-1].slice(start-1,stop).join(" ")});
  }
  return {label,topic,parts,text:parts.map(p=>p.text).join(" ")};
}

const cache = new Map();
const affinityCache = new Map();
async function affinity(id) {
  if (!affinityCache.has(id)) {
    const res = await fetch(import.meta.env.BASE_URL+"affinity-v1/"+id+".json");
    if (!res.ok) throw new Error("Índice no disponible");
    affinityCache.set(id,await res.json());
  }
  return affinityCache.get(id);
}
export async function loadPassage(ref) {
  if (!cache.has(ref.id)) {
    const response = await fetch(import.meta.env.BASE_URL+"rv1909/"+ref.id+".json");
    if (!response.ok) throw new Error("Libro no disponible");
    cache.set(ref.id,await response.json());
  }
  const passage = readPassage(ref,cache.get(ref.id));
  if (!passage.error) {
    try { passage.affinity = await affinity(ref.id); }
    catch { passage.offlineIndex = true; }
  }
  return passage;
}
