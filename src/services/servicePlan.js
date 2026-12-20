import { doctrines } from "../data/theology.js";
import { theologicalPlan } from "./theology.js";
import { indexLyrics, compareLyrics } from "./lyricMatch.js";
import { normalizeSearchText as clean, canonicalThemeKey as key } from "./songUtils.js";
import { getSongThemeKeys, isChristmasSong } from "./rotationStats.js";

// Editorial associations. A chapter without a verse uses all listed sections.
const passages = [
  ["genesis 1",1,31,"creación|soberanía"],
  ["exodo 14",1,31,"salvación|poder|confianza"],
  ["salmo 23",1,6,"confianza|providencia|consuelo"],
  ["salmo 46",1,11,"refugio|confianza"],
  ["salmo 51",1,19,"arrepentimiento|perdón"],
  ["salmo 96",1,13,"alabanza|misión"],
  ["salmo 100",1,5,"gratitud|alabanza"],
  ["salmo 103",1,22,"gratitud|perdón|amor de Dios"],
  ["salmo 121",1,8,"confianza|providencia"],
  ["salmo 150",1,6,"alabanza|adoración"],
  ["isaias 6",1,8,"santidad|misión"],
  ["isaias 9",6,7,"encarnación|paz"],
  ["isaias 53",1,12,"cruz|redención|sufrimiento"],
  ["mateo 6",5,15,"oración|perdón"],
  ["mateo 6",25,34,"providencia|confianza"],
  ["mateo 28",1,10,"resurrección"],
  ["mateo 28",16,20,"misión|evangelismo"],
  ["lucas 2",1,20,"navidad|encarnación"],
  ["lucas 15",1,32,"arrepentimiento|gracia"],
  ["juan 1",1,18,"encarnación|gloria"],
  ["juan 3",16,21,"amor de Dios|salvación"],
  ["juan 10",1,18,"confianza|redención"],
  ["juan 11",17,44,"resurrección|esperanza"],
  ["juan 15",1,17,"obediencia|amor de Dios"],
  ["romanos 3",21,31,"justificación|gracia"],
  ["romanos 5",1,11,"justificación|amor de Dios|paz"],
  ["romanos 6",1,23,"libertad en Cristo|santificación"],
  ["romanos 8",1,11,"libertad en Cristo|justificación"],
  ["romanos 8",12,17,"adopción"],
  ["romanos 8",18,30,"esperanza|sufrimiento"],
  ["romanos 8",31,39,"amor de Dios|confianza"],
  ["romanos 12",1,2,"consagración|santificación"],
  ["1 corintios 11",23,29,"santa cena|cruz"],
  ["1 corintios 15",1,58,"resurrección|esperanza"],
  ["2 corintios 5",14,21,"evangelio|justificación"],
  ["galatas 5",1,15,"libertad en Cristo"],
  ["efesios 1",3,14,"elección|adopción|redención"],
  ["efesios 2",1,10,"gracia|salvación"],
  ["efesios 2",11,22,"iglesia|paz"],
  ["efesios 6",10,18,"batalla espiritual|oración"],
  ["filipenses 2",5,11,"señorío|encarnación|cruz"],
  ["filipenses 4",4,9,"oración|paz|gratitud"],
  ["colosenses 1",15,23,"señorío|creación|redención"],
  ["1 tesalonicenses 4",13,18,"segunda venida|esperanza"],
  ["hebreos 11",1,40,"confianza|fidelidad"],
  ["hebreos 12",1,3,"cruz|sufrimiento"],
  ["1 pedro 1",3,9,"esperanza|resurrección"],
  ["1 juan 4",7,21,"amor de Dios"],
  ["apocalipsis 5",1,14,"adoración|redención"],
  ["apocalipsis 21",1,8,"esperanza|consuelo"],
  ["apocalipsis 22",6,21,"segunda venida"]
];
const cues = [
  ["gracia","gracia"],["misericordia compasion","misericordia"],["fiel fieles","fidelidad"],
  ["alegrare gozare regocijare regocijaos","gozo"],["confiare refugio fortaleza","confianza"],
  ["salvacion salvarme","salvación"],["cordero sangre","redención"],["eternidad vida-eterna","vida eterna"],["perdona perdonado perdonados perdonar","perdón"],
  ["resucito resucitado resucitar","resurrección"],["calvario crucificado madero","cruz"],
  ["salvo salvos salvar salvador","salvación"],["redimidos redimio rescato","redención"],
  ["confio confiar pastor","confianza"],["agradecer gracias","gratitud"],
  ["alabad alabar cantad","alabanza"],["santo","santidad"],["orar orad","oración"],
  ["creador creo-los-cielos","creación"],["libertad libres","libertad en Cristo"],
  ["adoptados","adopción"],["justificados","justificación"],["nacimiento belen","encarnación"],
  ["regresara vendra-otra-vez","segunda venida"],["amo-dios dios-nos-amo amor-de-cristo","amor de Dios"]
];
export function sermonThemes(input, songs) {
  const text = clean(input).replace(/\bsalmos\b/g,"salmo");
  const matches = new Map();
  const add = t => matches.set(key(t), t);
  const ref = input.trim().match(/^((?:[12]\s*)?[a-záéíóúñ]+)\s+(\d+)(?:\s*:\s*(\d+)(?:\s*[-–]\s*(\d+))?)?(?=\s|$|[,;.])/i);
  if (ref) {
    const chapter = clean(ref[1]).replace(/^salmos$/,"salmo").replace(/^([12])\s*/,"$1 ")+" "+ref[2];
    const start = Number(ref[3] || 1), end = Number(ref[4] || ref[3] || Infinity);
    for (const [name,a,b,themes] of passages) {
      if (chapter === name && start <= end && start <= b && end >= a) themes.split("|").forEach(add);
    }
  }
  const contains = phrase => (" "+text+" ").includes(" "+clean(phrase)+" ");
  if (text) {
    for (const song of songs) for (const t of [song.mainTheme,...(song.otherThemes || [])]) {
      if (t && contains(t) && !matches.has(key(t))) add(t);
    }
    for (const [words,t] of cues) if (words.split(" ").some(contains)) add(t);
  }
  return matches;
}

export function servicePlan(songs, schedule, latest, passage = null, index = indexLyrics(songs)) {
  const input = passage ? [passage.topic,passage.text].filter(Boolean).join(" ") : schedule.sermonFocus || "";
  const focus = new Map();
  for (const part of passage?.parts || []) {
    for (const [k,t] of sermonThemes(part.reference,[])) focus.set(k,t);
  }
  for (const [k,t] of sermonThemes(input,songs)) if (!focus.has(k)) focus.set(k,t);
  const theology = theologicalPlan(passage,songs);
  const matches = compareLyrics(input,index);
  if (theology.abstain && !passage.topic) {
    matches.clear();
    focus.clear();
  }
  const hasMatches = Boolean(focus.size || matches.size || theology.links.size);
  const usedTopics = new Set();
  const byId = new Map(songs.map(s => [s.id,s]));
  const chosen = new Set(schedule.songs.map(s => s.songId));
  const counts = new Map(), covered = new Set();
  let aligned = 0, recent = 0, intentional = 0, missing = 0;
  for (const entry of schedule.songs) {
    const song = byId.get(entry.songId);
    if (latest.get(entry.songId)?.days <= 30) {
      recent++;
      if (entry.repeatReason) intentional++;
    }
    if (!song?.mainTheme) missing++;
    else {
      const k = key(song.mainTheme);
      counts.set(k, {theme:song.mainTheme, count:(counts.get(k)?.count || 0)+1});
    }
    const hits = [...getSongThemeKeys(song || {})].filter(k => focus.has(k));
    const link = theology.links.get(entry.songId);
    link?.related.forEach(k=>usedTopics.add(k));
    link?.profile.topics.forEach(k=>covered.add(key(doctrines[k].name)));
    if (hits.length || matches.has(entry.songId) || link) aligned++;
    hits.forEach(k => covered.add(k));
  }
  const allowChristmas = schedule.date?.slice(5,7) === "12" || focus.has("navidad");
  const suggestions = [];
  if (hasMatches) for (const song of songs) {
    if (chosen.has(song.id) || (!allowChristmas && isChristmasSong(song))) continue;
    const hits = [...getSongThemeKeys(song)].filter(k => focus.has(k));
    const match = matches.get(song.id);
    const link = theology.links.get(song.id);
    if (!link && !match && !hits.length) continue;
    const days = latest.get(song.id)?.days;
    const rotation = days == null ? 2 : days > 90 ? 3 : days > 30 ? 2 : days > 14 ? 1 : 0;
    const fresh = link?.related.some(k=>!usedTopics.has(k)) || hits.some(k=>!covered.has(k));
    // Passage weights: doctrine, meaning, rotation, complementary topics, literal overlap.
    const score = passage?.parts ? 45*(link?.strength ?? (hits.length ? .38 : 0)) +
      25*(link?.meaning ?? 0) + 15*rotation/3 + 10*Number(fresh) + 5*Math.min(1,(match?.score || 0)/8)
      : Math.min(20,(match?.score || 0)*3) + Math.min(2,hits.length)*6 +
      rotation * 2 + Number(hits.some(k => !covered.has(k))) * 3 +
      Number(focus.has(key(song.mainTheme))) * 2 + Number(!counts.has(key(song.mainTheme)));
    const reason = link ? link.topic.name + " · " + link.profile.summary : [match && "Letra · "+match.words.join(", "),
      hits.length ? "Tema · "+hits.slice(0,2).map(k=>focus.get(k)).join(", ") : null].filter(Boolean).join(" · ");
    suggestions.push({song, days, score, reason, link, themes:hits, words:match?.words});
  }
  suggestions.sort((a,b) => b.score-a.score || (b.days ?? 0)-(a.days ?? 0) || a.song.title.localeCompare(b.song.title,"es"));
  return {hasMatches, focus:[...theology.names,...[...focus.values()].filter(t=>!theology.names.some(name=>key(name)===key(t)))], gaps:[...focus].filter(([k]) => !covered.has(k)).map(([,t])=>t),
    counts:[...counts.values()].sort((a,b)=>b.count-a.count), aligned, recent, intentional, missing, suggestions};
}
