import test from "node:test";
import assert from "node:assert/strict";
import {readShelf,saveSnapshot,forgetShelf,snapshotService,scoreUrl,scoreBlob,downloadCachedScore} from "./rehearsalCache.js";

test("Orden local separado por cuenta, actualizado y limitado a doce servicios",()=>{
  const values=new Map();
  globalThis.localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  for(let id=1;id<=15;id++) assert.ok(saveSnapshot("u",{id}));
  saveSnapshot("u",{id:9,label:"cambio"});
  assert.equal(readShelf("u")[0].label,"cambio");
  assert.equal(readShelf("u").length,12);
  assert.equal(readShelf("u").filter(s=>s.id===9).length,1);
  assert.deepEqual(readShelf("another"),[]);
  forgetShelf("u");
  assert.deepEqual(readShelf("u"),[]);
  delete globalThis.localStorage;
});

test("Las copias respetan visibilidad y excluyen enlaces externos",()=>{
  globalThis.location=new URL("https://local.example/");
  const song={title:"Himno",mainKey:"G",capo:2,entry:{notes:"Entrada"},full:{private:"omit"},previewUrl:"https://drive.google.com/test.pdf"};
  const snapshot=snapshotService({id:"a"},[song],false,"Reunión","k");
  assert.equal(snapshot.songs[0].notes,"Entrada");
  assert.equal(snapshot.songs[0].mainKey,undefined);
  assert.equal(snapshot.songs[0].full.private,undefined);
  assert.equal(snapshot.songs[0].pdfUrl,"");
  assert.equal(scoreUrl({pdfUrl:"/pdfs/himno.pdf?v=2"}),"https://local.example/pdfs/himno.pdf?v=2");
  delete globalThis.location;
});

test("Descargas simultáneas comparten una solicitud y un HTML no sustituye al PDF",async()=>{
  Object.defineProperty(navigator,"onLine",{value:true,configurable:true});
  const originalFetch=globalThis.fetch;
  const cache=new Map();
  globalThis.caches={open:async()=>({match:async k=>cache.get(k)?.clone(),put:async(k,v)=>cache.set(k,v)})};
  let calls=0;
  globalThis.fetch=async url=>{calls++;return new Response(url==="bad"?"<html>Missing</html>":"%PDF-1.7\n%%EOF");};
  try {
    await Promise.all([scoreBlob("a"),scoreBlob("a")]);
    assert.equal(calls,1);
    assert.ok(cache.has("a"));
    await assert.rejects(scoreBlob("bad"));
    assert.ok(!cache.has("bad"));
  } finally {delete navigator.onLine; globalThis.fetch=originalFetch;delete globalThis.caches;}
});

// A fresh viewer can retrieve saved bytes with the network disabled, and
// downloading the copy does not use the network or the PDF renderer.
test("La descarga y lectura offline usan exclusivamente bytes guardados",async()=>{
  const saved=new Response("%PDF-1.7\n%%EOF",{headers:{"Content-Type":"application/pdf"}});
  const origFetch=globalThis.fetch,origTimeout=globalThis.setTimeout;
  const origCreate=URL.createObjectURL,origRevoke=URL.revokeObjectURL;
  let clicked=false,removed=false,downloadedBlob,revoked=false;
  const anchor={click(){clicked=true;},remove(){removed=true;}};
  Object.defineProperty(navigator,"onLine",{value:false,configurable:true});
  globalThis.fetch=()=>{throw Error("No debe acceder a la red");};
  globalThis.caches={open:async()=>({match:async k=>k==="stored-offline" ? saved.clone() : undefined})};
  globalThis.document={createElement:()=>anchor,body:{append(){}}};
  URL.createObjectURL=blob=>{downloadedBlob=blob;return "blob:synthetic";};
  URL.revokeObjectURL=()=>{revoked=true;};
  globalThis.setTimeout=fn=>{fn();return 0;};
  try {
    assert.equal(await (await scoreBlob("stored-offline")).text(),"%PDF-1.7\n%%EOF");
    await downloadCachedScore("stored-offline","Copia: prueba");
    assert.equal(anchor.download,"Copia- prueba.pdf");
    assert.equal(await downloadedBlob.text(),"%PDF-1.7\n%%EOF");
    assert.ok(clicked && removed && revoked);
    await assert.rejects(downloadCachedScore("missing","Copia"));
  } finally {
    delete navigator.onLine;delete globalThis.caches;delete globalThis.document;
    globalThis.fetch=origFetch;globalThis.setTimeout=origTimeout;URL.createObjectURL=origCreate;URL.revokeObjectURL=origRevoke;
  }
});
