import test from "node:test";
import assert from "node:assert/strict";
import { nearbyUses } from "./planning.js";
import { proposeOrder, alternatives, songEntry, typicalLength } from "./orderProposal.js";

const song=(id,mainTheme)=>({id,title:"Ejemplo "+id,mainTheme});
const songs=[song("a","gracia"),song("b","adoración"),song("c","consagración"),song("d","fe"),song("e","gracia")];
const plan={suggestions:songs.map((song,i)=>({song,score:95-i,themes:["gracia"]}))};
test("Propone apertura, mensaje y respuesta sin duplicar ni modificar lo ya elegido",()=>{
  const proposed=proposeOrder(plan,songs,[],3,new Map());
  assert.deepEqual(proposed.map(x=>x.song.id),["b","a","c"]);
  assert.deepEqual(proposed.map(x=>x.role),["Apertura","Mensaje","Respuesta"]);
  const first=Object.freeze({...songEntry(songs[0]),notes:"Mantener"});
  const extra=proposeOrder(plan,songs,[first],3,new Map());
  assert.equal(extra.length,2);
  assert.ok(!extra.some(item=>item.song.id==="a"));
  assert.equal(first.notes,"Mantener");
  assert.deepEqual(["domingo-manana","domingo-tarde","miercoles-oracion"].map(typicalLength),[5,4,3]);
});
test("Revisa siete días en ambas direcciones, omite cancelados y protege el día del servicio",()=>{
  const s={id:"current",date:"2026-06-14"};
  const service=(date,id)=>({date:"2026-06-"+date,songs:[{songId:id}]});
  const nearby=nearbyUses([service("07","a"),service("21","a"),service("22","b"),service("14","c"),
    {...service("12","d"),status:"cancelado"},{...service("14","e"),id:s.id}],s);
  assert.deepEqual([...nearby.get("a")],[-7,7]);
  assert.equal(nearby.size,2);
  const result=proposeOrder(plan,songs,[],3,nearby);
  assert.ok(!result.some(({song})=>nearby.has(song.id)));
  assert.equal(proposeOrder(plan,songs,[],6,nearby).length,4);
});
test("Respeta descanso, evita relleno y omite especiales y cantos inactivos",()=>{
  const suggestions=[{...plan.suggestions[0],days:22},{...plan.suggestions[1],themes:[],words:["luz"]},
    {...plan.suggestions[2],song:{...songs[2],category:"Especial"}},
    {...plan.suggestions[3],song:{...songs[3],active:false}},plan.suggestions[4]];
  assert.deepEqual(proposeOrder({suggestions},songs,[],5,new Map(),true).map(s=>s.song.id),["e"]);
});
test("Reemplazar conserva afinidad y excluye seleccionados y repeticiones próximas",()=>{
  const choices=alternatives(songs[0],songs,new Set(["a","b"]),plan,new Map(),new Map([["c",new Set([7])]]));
  assert.deepEqual(choices.map(x=>x.song.id),["e","d"]);
  assert.equal(alternatives(songs[0],songs,new Set(),{suggestions:[]},new Map(),new Map())[0].song.id,"e");
  assert.equal(alternatives(songs[0],songs,new Set(),{suggestions:[]},new Map([["e",{days:20}]]),new Map(),true).length,0);
});
