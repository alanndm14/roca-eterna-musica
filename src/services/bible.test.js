import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { books } from "../data/bibleBooks.js";
import { parseReference, readPassage } from "./bible.js";
import { servicePlan } from "./servicePlan.js";
import { indexLyrics } from "./lyricMatch.js";

const book = id => JSON.parse(readFileSync(new URL("../../public/rv1909/"+id+".json", import.meta.url)));
test("Los 66 libros, 1189 capítulos y 31102 versículos se resuelven con texto",()=>{
  let chapters=0, verses=0;
  assert.equal(books.length,66);
  books.forEach((name,i)=>{
    const data = book(i+1);
    chapters += data.length;
    data.forEach((chapter,c)=>chapter.forEach((verse,v)=>{
      const ref = parseReference(name+" "+(c+1)+":"+(v+1));
      assert.equal(ref.id,i+1);
      assert.ok(verse.trim());
      assert.equal(readPassage(ref,data).text,verse);
      verses++;
    }));
  });
  assert.equal(chapters,1189);
  assert.equal(verses,31102);
});
test("Abreviaturas, capítulos completos, rangos y errores",()=>{
  assert.equal(parseReference("3 Jn 2").label,"3 Juan 1:2");
  assert.equal(parseReference("Salmo 23").label,"Salmos 23");
  assert.equal(parseReference("Cantar de los Cantares 2:1").id,22);
  assert.equal(readPassage(parseReference("Ef. 2:22–3:2"),book(49)).parts.length,2);
  assert.equal(readPassage(parseReference("Ef 2"),book(49)).text,book(49)[1].join(" "));
  assert.ok(readPassage(parseReference("Juan 3:99"),book(43)).error);
  assert.ok(parseReference("Juan 3:16-10").error);
  assert.ok(parseReference("Juan 3:16,17").error);
  assert.equal(parseReference("gracia y perdón"),null);
});
test("Letras y PDF aportan evidencia sin etiquetas y sin premiar repeticiones",()=>{
  const songs = [
    {id:1,title:"A",lyricsSections:[{text:"Mi refugio y fortaleza"}]},
    {id:2,title:"B",pdfSearchText:"Fortaleza ".repeat(12)},
    {id:3,title:"C",lyricsText:"Dios y Señor"},
    {id:4,title:"D",localPdfPath:"/pdfs/voz%20fiel.pdf"},
    {id:5,title:"E",mainTheme:"confianza"}
  ];
  const index = indexLyrics(songs,{"voz fiel.pdf":"fortaleza"});
  const plan=servicePlan(songs,{songs:[],sermonFocus:"Mi refugio y fortaleza en Dios"},new Map(),null,index);
  assert.equal(plan.suggestions[0].song.id,1);
  assert.deepEqual(plan.suggestions.map(x=>x.song.id).sort(),[1,2,4,5]);
  assert.equal(plan.suggestions.find(x=>x.song.id===2).score,plan.suggestions.find(x=>x.song.id===4).score);
  assert.match(plan.suggestions.find(x=>x.song.id===5).reason,/^Tema/);
  const ref=parseReference("Hab 3:19");
  assert.match(servicePlan(songs,{songs:[],sermonFocus:ref.label},new Map(),readPassage(ref,book(ref.id)),index).suggestions.find(x=>x.song.id===1).reason,/fortaleza/);
});
