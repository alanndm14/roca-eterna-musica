import test from "node:test";
import assert from "node:assert/strict";
import { servicePlan, sermonThemes } from "./servicePlan.js";
const songs = [
  {id:"a",title:"A",mainTheme:"gracia",otherThemes:["salvación"]},
  {id:"b",title:"B",mainTheme:"gracia"},
  {id:"c",title:"C",mainTheme:"gracia"},
  {id:"d",title:"D",mainTheme:"gracia",category:"Navidad"},
  {id:"e",title:"E",mainTheme:"gratitud"}
];
test("Distingue secciones, libros numerados y texto libre",()=>{
  assert.deepEqual([...sermonThemes("Romanos 8:12–17",songs).values()],["adopción"]);
  assert.ok(sermonThemes("1 Juan 4:10",songs).has("amordedios"));
  assert.equal(sermonThemes("Juan 4:10",songs).size,0);
  assert.ok(sermonThemes("Damos gracias",songs).has("gratitud"));
});
test("El orden favorece el descanso y excluye Navidad y cantos ya elegidos",()=>{
  const service = {date:"2026-06-21",sermonFocus:"Efesios 2:8-9",songs:[{songId:"a",repeatReason:"Serie"}]};
  const result = servicePlan(songs,service,new Map([["a",{days:10}],["c",{days:103}]]));
  assert.deepEqual(result.suggestions.map(x=>x.song.id),["c","b"]);
  assert.equal(result.recent,1);
  assert.equal(result.intentional,1);
  assert.equal(result.aligned,1);
  assert.deepEqual(result.gaps,[]);
  assert.equal(result.counts[0].count,1);
  assert.equal(servicePlan(songs,{...service,date:"2026-12-20"},new Map()).suggestions.length,3);
});
