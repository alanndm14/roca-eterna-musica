import { chapters, sections, doctrines, profiles } from "../data/theology.js";
import { parseReference } from "./bible.js";
import { normalizeSearchText as clean } from "./songUtils.js";

const byFile = new Map(), byTitle = new Map();
const topicKeys = Object.keys(doctrines);
const references = profiles.map((p,i)=>{
  byFile.set(p.file.toLowerCase(),i);
  byTitle.set(clean(p.title),i);
  return p.refs.map(parseReference);
});
const contexts = chapters.map(line=>{
  const map = [];
  for (const range of line.split("|")) {
    const [bounds,...topics] = range.split(" ");
    const [a,b=a] = bounds.split("-").map(Number);
    for (let c=a;c<=b;c++) map[c] = topics;
  }
  return map;
});
const detailed = sections.map(line=>{
  const [ref,topics] = line.split("|");
  return [parseReference(ref),topics.split(" ")];
});
function overlaps(r,p) {
  return r.id===p.id && r.chapter===p.chapter && (r.verse??1)<=p.stop && (r.end??Infinity)>=p.start;
}
function lookup(song) {
  let file = (song.localPdfPath || song.pdfLocalPath || "").split("?")[0].split("/").pop();
  try { file=decodeURIComponent(file); } catch { /* literal percent */ }
  return byFile.get(file.toLowerCase()) ?? byTitle.get(clean(song.title));
}
export function profileFor(song) { return profiles[lookup(song)]; }

export function theologicalPlan(passage,songs) {
  const parts = passage?.parts || [];
  const themes = new Map(), similarities = new Map(), links = new Map();
  let abstain = false;
  const add = (k,w)=>{ if (doctrines[k]) themes.set(k,Math.max(w,themes.get(k)||0)); };
  for (const part of parts) {
    const precise = detailed.filter(([r])=>overlaps(r,part));
    const context = precise.length ? precise.flatMap(([,t])=>t) : contexts[part.id-1]?.[part.chapter] || [];
    if (context[0]==="-") { abstain = true; continue; }
    context.forEach((k,j)=>add(k, precise.length ? (j===0 ? 1 : .86) : .55));
    const rows = passage.affinity?.[part.chapter-1]?.slice(part.start-1,part.stop) || [];
    for (const [topics,nearest] of rows) {
      for (const [i,v] of topics) {
        const key = topicKeys[i];
        if (context.includes(key) && v>=38) add(key,.78);
        else if (!precise.length && v>=60) add(key,.65);
      }
      for (const [i,v] of nearest) similarities.set(i,Math.max(v,similarities.get(i)||0));
    }
  }
  const names = [...themes.keys()].map(k=>doctrines[k].name);
  if (!parts.length || (abstain && !themes.size)) return {links,names,abstain};
  for (const song of songs) {
    const i=lookup(song), profile=profiles[i];
    if (!profile) continue;
    const direct = references[i].find(r=>parts.some(p=>overlaps(r,p)));
    const related = profile.topics.filter(k=>themes.has(k));
    const doctrinal = Math.max(0,...related.map(k=>themes.get(k)*(profile.topics[0]===k ? 1 : .77)));
    const similarity = Math.max(0,Math.min(1,((similarities.get(i)||0)-28)/37));
    if (!direct && !related.length) continue;
    const topic = doctrines[related[0] || profile.topics[0]];
    const primary = themes.has(profile.topics[0]);
    const directFit = (primary ? .9 : related.length ? .82 : .68) +
      Math.min(.1, .05*Math.max(0,related.length-1));
    const relation = direct ? "Pasaje relacionado" : doctrinal>=.66 ? "Doctrina" : "Contexto";
    links.set(song.id,{profile,topic,related,reference:direct?.label,relation,
      strength:direct ? Math.max(directFit,doctrinal*.95) : doctrinal*.89,
      meaning:direct ? .82+.18*similarity : .75*similarity+.25*doctrinal});
  }
  return {links,names,abstain:false};
}
