import {test} from "node:test";
import assert from "node:assert/strict";
import {musicBackup,backupRecord} from "./musicBackup.js";

test("El respaldo limita perfiles y omite credenciales anidadas",()=>{
  const item=backupRecord("users","u",{email:"demo",role:"editor",device:{token:"no"},visits:20});
  assert.deepEqual(item,{id:"u",data:{email:"demo",role:"editor"}});
  assert.deepEqual(backupRecord("settings","main",{a:{api_key:"no",privateKey:"no",fcmToken:"no",mainKey:"A"}}).data,{a:{mainKey:"A"}});
});

test("Preserva referencias y guías sin modificar las colecciones",async()=>{
  const sample={songs:[{id:"a",data:{title:"Canto"}}],schedules:[{id:"b",data:{songs:[{songId:"a"}]}}],"songs/a/practiceGuides":[{id:"g",data:{name:"Guía"}}]};
  const copy=await musicBackup(async path=>sample[path]||[],"2.0.0");
  const result=JSON.parse(JSON.stringify(copy));
  for(const key of Object.keys(sample))assert.deepEqual(result.collections[key],sample[key]);
});

test("Un error de permisos interrumpe la copia en vez de entregar un archivo incompleto",async()=>{
  await assert.rejects(()=>musicBackup(async path=>{if(path==="users")throw Error("denied");return [];},"2.0.0"),/denied/);
});
