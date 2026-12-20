import { canonicalThemeKey as key } from "./songUtils.js";
import { getSongThemeKeys, isChristmasSong } from "./rotationStats.js";
import { doctrines } from "../data/theology.js";
import { profileFor } from "./theology.js";

export function songEntry(s) {
  return {songId:s.id, titleSnapshot:s.title, keySnapshot:s.keyWithCapo || s.mainKey || "",
    notes:s.internalNotes || "", pdfUrl:s.pdfPreviewUrl || s.pdfUrl || s.drivePdfUrl || s.chordsUrl || ""};
}

export function typicalLength(type) {
  return ({"domingo-manana":5,"domingo-tarde":4,"miercoles-oracion":3})[type] || 4;
}

export function proximityLabel(offsets) {
  if (!offsets) return "";
  return [...offsets].sort((a,b)=>a-b).map(n=>!n ? "Otro servicio ese día" :
    Math.abs(n)+(Math.abs(n)===1 ? " día " : " días ")+(n<0 ? "antes" : "después")).join(" · ");
}

function available(s) {
  return !s.deleted && s.active!==false && key(s.category)!=="especial";
}
function subjects(s) {
  const values=getSongThemeKeys(s);
  for (const k of profileFor(s)?.topics || []) values.add(key(doctrines[k].name));
  return values;
}
function main(s) {
  const first=profileFor(s)?.topics[0];
  return key(first ? doctrines[first].name : s.mainTheme);
}
function stage(s) {
  const topic=main(s);
  if (key(s.mainTheme)==="adoracion" || key(s.mainTheme)==="alabanza" || (profileFor(s)?.topics.includes("ado") && !profileFor(s)?.topics.includes("con"))) return 0;
  if (/adoracion|alabanza|santidadde|creacion|senorio|gloria|trinidad|majestad/.test(topic)) return 0;
  if (/gratitud|gozo|bondad|fidelidad|providencia|soberania/.test(topic)) return 1;
  if (/mision|esperanza|consagracion|regreso|nuevacreacion|iglesia|perseverancia/.test(topic)) return 4;
  if (/oracion|confianza|refugio|santificacion|obediencia|consuelo|paz|arrepentimiento/.test(topic)) return 3;
  return 2;
}

export function proposeOrder(plan, songs, entries, total, nearby, resting=false) {
  const chosen = new Set(entries.map(e=>e.songId));
  const used = new Set(songs.filter(s=>chosen.has(s.id)).map(main));
  const candidates = plan.suggestions.filter(({song,days,link,themes,words})=>
    available(song) && !chosen.has(song.id) && days!==0 && !nearby.get(song.id)?.has(0) &&
    (!resting || days==null || days>30) && (link || themes?.length || words?.length>=2));
  const picked=[];
  const roles = new Map(candidates.map(item=>[item.song.id,stage(item.song)]));
  const count = Math.min(total-entries.length,candidates.length);
  const center = Math.max(0,Math.min(count-1,Math.floor((total-1)/2)-entries.length));
  const rotationCost = item => nearby.has(item.song.id) ? 180 : item.days<=30 ? 12 : 0;
  while (picked.length + entries.length < total) {
    let best, high=-Infinity;
    for (const item of candidates) {
      if (chosen.has(item.song.id)) continue;
      const role=roles.get(item.song.id);
      // After the anchor, reserve an opening and a closing response when possible.
      const fit = picked.length===1 && center>0 ? (2-role)*9 :
        picked.length===(center>0 ? 2 : 1) && count>center+1 ? (role-2)*9 : 0;
      const score=item.score+fit-rotationCost(item)-(used.has(main(item.song)) ? 16 : 0);
      if (score>high) { high=score; best=item; }
    }
    if (!best) break;
    picked.push(best);
    chosen.add(best.song.id);
    used.add(main(best.song));
  }
  // Reserve the strongest match for the message, then frame it with praise and response.
  const anchor=picked.shift();
  if (!anchor) return [];
  picked.sort((a,b)=>stage(a.song)-stage(b.song));
  picked.splice(center,0,anchor);
  return picked.map((item,i)=>({...item,role:item===anchor ? "Mensaje" :
    i+entries.length===0 ? "Apertura" : i===picked.length-1 ? "Respuesta" :
    center>i ? "Preparación" : "Reflexión"}));
}

export function alternatives(original,songs,chosen,plan,latest,nearby,resting=false) {
  if (!original) return [];
  const keys=subjects(original);
  const ranked=new Map(plan.suggestions.map(item=>[item.song.id,item]));
  const options=[];
  for (const song of songs) {
    if (!available(song) || song.id===original.id || chosen.has(song.id) || nearby.has(song.id) ||
        (!isChristmasSong(original) && isChristmasSong(song))) continue;
    const days=latest.get(song.id)?.days;
    if (days<=7 || (resting && days<=30)) continue;
    const item=ranked.get(song.id);
    const shared=[...subjects(song)].filter(t=>keys.has(t));
    const fits=Boolean(item?.link || item?.themes?.length);
    if (!shared.length && !fits) continue;
    const score=Number(fits)*45 + Number(shared.length>0)*35 + (item?.score || 0)*.35 +
      Number(main(original)===main(song))*10 - (days<=30 ? 18 : 0);
    const reason=fits ? item.link?.topic.name || item.reason : "Tema en común";
    options.push({song,reason,score,days});
  }
  return options.sort((a,b)=>b.score-a.score || (b.days??Infinity)-(a.days??Infinity)).slice(0,3);
}
