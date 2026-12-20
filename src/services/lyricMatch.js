import { normalizeSearchText as clean } from "./songUtils.js";

const vocabulary = text => new Set(clean(text).split(" "));
const ignored = vocabulary(`
  add además ahora ahí algo alguno allá allí alrededor ambos amén ante antes aquel aquella aquellas
  aquellos aquí asus así aun aunque aún bien bis cada capo como con coro cosa cosas csus cual cuando
  cuanto cuya cuyo cómo dado dar daré decir deje del demás desde después dice dijo dim donde dos dsus día
  días dónde ella ellas ellos entonces entre era eran eres esa esas ese eso esos esta estaba estaban
  estamos estando estar estaré estas este esto estos estoy estribillo estrofa estuvo está están estás
  estén esus final fue fueron gran grande gsus habido habrá habré había habían hace hacer haces hacia
  hago han hará has hasta hay he hemos hicieron hizo hombres hoy instrumental interludio intro iré jamás
  junto las les letra los maj manera mas mientras mis misma mismo muy más mía mío nada nadie ninguno no
  nos nosotros nuestra nuestras nuestro nuestros nunca oh otra otras otro otros para pero por porque
  porqué pre precoro puedan puede pueden puente pues puesto que quien quienes quiero repetir salmo salmos
  sea sean seas según ser será serán serás sería si sido siempre siendo sin sino sobre sois sol son soy
  sus sólo tal tales también tan tanto tantos tarde tener tenga tengan tengas tengo tenía tiene tienes
  toda todas todo todos tono tras tres tus tuve tuya tuyo tuyos una unas uno unos veces ver verso
  versículo vez vosotras vosotros voy vuestra vuestras vuestro vuestros ya éstos
`);
const common = vocabulary(`
  agua ahora alma alto amor andar aqui camino casa cielo corazon cristo david deseo dios fruto gloria
  hijo hombre jehova jesucristo jesus lugar mano mundo noche nombre obra padre parte paso pueblo rey
  senor tiempo tierra vida voz
`);
const anchors = vocabulary(`
  adoracion adorad adorado adorar adorare alabad alabanza alabare alegrare alegria aleluya
  aliento amparo bendecire benignidad bondad calvario cantaré confianza confiare confio consolador
  consuelo cordero cruz escudo esperanza espiritu eterna eternidad eterno fe fidelidad fiel fortaleza
  glorioso gozare gozo gracia gracias gratitud herencia humildad justicia justificado justo libertad luz
  madero majestad mansedumbre misericordia misericordioso oracion orar paciencia pacto pan pasto pastor
  pastoreara pastores pastos paz pecado pecador perdon perdona perdonado perdonar poderoso principio
  promesa redencion redentor redimido refugio reino reposo rescate resucitado resucitare
  resucito resurreccion roca sabiduria sabio sacrificio salvacion salvador salvar salvo sangre sanidad
  santidad santo santuario seguridad siervo soberano temor tiniebla trono ungido unigenito vencio
  verbo verdad victoria
`);

function terms(text) {
  const result = new Map();
  for (const word of text.toLowerCase().match(/[a-záéíóúüñ]+/g) || []) {
    if (word.length < 3 && word !== "fe") continue;
    const normalized = clean(word);
    if (ignored.has(normalized)) continue;
    const stem = normalized.length > 4 && !normalized.endsWith("mos") ? normalized.replace(/([aeiou])s$/,"$1") : normalized;
    if (!ignored.has(stem)) result.set(stem,word);
  }
  return result;
}

export function indexLyrics(songs, fallback = {}) {
  const lyrics = new Map(), frequency = new Map();
  for (const song of songs) {
    let file = (song.localPdfPath || song.pdfLocalPath || "").split("?")[0].split("/").pop();
    try { file = decodeURIComponent(file); } catch { /* Keep literal percent signs. */ }
    const backup = file ? fallback[file.toLowerCase()] :
      fallback[clean(song.title).replaceAll(" ","-")+".pdf"];
    const sources = [(song.lyricsSections || []).map(s=>s.text).join(" "),song.lyricsText,
      song.pdfSearchText,song.pdfOcrText,song.pdfText, backup];
    for (const text of sources) {
      if (!text?.trim() || /^(?:texto de (?:ejemplo|prueba)|placeholder|letra pendiente|sin letra|pendiente)$/i.test(text.trim())) continue;
      const words = terms(text);
      if (!words.size || (backup && words.size < 4 && text !== backup)) continue;
      lyrics.set(song.id,words);
      for (const word of words.keys()) frequency.set(word,(frequency.get(word) || 0)+1);
      break;
    }
  }
  return {lyrics,frequency};
}

// Weight distinct words by rarity in this repertoire. Repeated choruses count once.
export function compareLyrics(text,{lyrics,frequency}) {
  const matches = new Map();
  const query = [...terms(text).keys()].filter(k=>frequency.has(k));
  const weight = k => common.has(k) ? 0.35 :
    Math.min(3, Math.log(1+lyrics.size/frequency.get(k))) + (anchors.has(k) ? 1.5 : 0);
  query.sort((a,b)=>weight(b)-weight(a));
  if (!query.length) return matches;
  for (const [id,words] of lyrics) {
    const hits = query.filter(k=>words.has(k)).slice(0,4);
    if (!hits.some(k=>anchors.has(k)) &&
        (hits.length < 2 || !hits.some(k=>!common.has(k)))) continue;
    const score = hits.reduce((sum,k)=>sum+weight(k),0);
    matches.set(id,{score,words:hits.slice(0,3).map(k=>words.get(k))});
  }
  return matches;
}
