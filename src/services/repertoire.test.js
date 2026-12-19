import test from "node:test";
import assert from "node:assert/strict";
import { countSongThemes, getSongCategoryOptions, normalizeSong } from "./songUtils.js";
import { parseSongsTable, mergeImportedSong } from "./importSongs.js";

test("Un canto cuenta una sola vez por tema incluso con variantes", () => {
  const totals = countSongThemes([{mainTheme:"oración", tags:["oracion","ORACIÓN"],otherThemes:["gracia"]},{tags:["oración"]}]);
  assert.equal(totals.get("oracion").count, 2);
  assert.equal(totals.get("gracia").count, 1);
});

test("Normal es única para alta, importación, filtros y fichas antiguas", () => {
  assert.deepEqual(getSongCategoryOptions({songCategoryOptions:["Normal","Navidad"]}, [{category:"normal"}], " NORMAL "), ["Normal","Navidad"]);
  assert.equal(normalizeSong({category:"normal"}).category,"Normal");
  assert.equal(normalizeSong({}).category,"Normal");
});

test("Cambiar solo temas conserva la ficha y omite celdas vacías", () => {
  const song = normalizeSong({id:"a",title:"Canto",mainTheme:"gracia",otherThemes:["cruz"],category:"Himno moderno",mainKey:"G",capo:3,lyricsSections:[{text:"Prueba"}],youtubeUrl:"video",localPdfPath:"canto.pdf",coverImagePath:"foto",musicReviewStatus:"completado"});
  const row = parseSongsTable("titulo,tema_principal,youtube,capo,otros_temas\nCanto,amor de dios,,,").songs[0];
  const merged = normalizeSong(mergeImportedSong(song,row));
  assert.deepEqual(merged,{...song,mainTheme:"amor de dios",tags:["amor de dios","cruz"]});
});

test("Cero y no explícitos actualizan capo y cambio de tono", () => {
  const row = parseSongsTable("nombre,capo,cambio_de_tono\nCanto,0,no").songs[0];
  const merged = mergeImportedSong({title:"Canto",mainKey:"E",capo:2,keyWithCapo:"F#",hasKeyChange:true},row);
  assert.equal(merged.keyWithCapo,"E");
  assert.equal(merged.hasKeyChange,false);
});
