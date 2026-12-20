import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chapters, sections, profiles, doctrines } from "../data/theology.js";
import { readPassage, parseReference } from "./bible.js";
import { servicePlan } from "./servicePlan.js";

const files = new Map();
function load(folder,id) {
  const path = "../../public/"+folder+"/"+id+".json";
  if (!files.has(path)) files.set(path, JSON.parse(readFileSync(new URL(path,import.meta.url))));
  return files.get(path);
}
function passage(label) {
  const ref = parseReference(label);
  assert.ok(ref?.id,label);
  const result=readPassage(ref,load("rv1909",ref.id));
  assert.ok(!result.error,label);
  return {...result,affinity:load("affinity-v1",ref.id)};
}
test("Each verse has contextual vectors and chapters have no gaps",()=>{
  let count=0;
  assert.equal(chapters.length,66);
  chapters.forEach((line,i)=>{
    const index=load("affinity-v1",i+1), book=load("rv1909",i+1);
    let next=1;
    for (const r of line.split("|")) {
      const [bounds,...topics]=r.split(" ");
      const [a,b=a]=bounds.split("-").map(Number);
      assert.equal(a,next);
      next=b+1;
      topics.forEach(t=>assert.ok(t==="-" || doctrines[t],t));
    }
    assert.equal(next,book.length+1);
    assert.equal(index.length,book.length);
    index.forEach((rows,c)=>{
      assert.equal(rows.length,book[c].length);
      for (const [themes,songs] of rows) {
        assert.equal(themes.length,2);
        assert.equal(songs.length,10);
        assert.ok(themes.every(([id,v])=>id>=0 && id<Object.keys(doctrines).length && Number.isFinite(v)));
        assert.ok(songs.every(([id,v])=>profiles[id] && Number.isFinite(v)));
        count++;
      }
    });
  });
  assert.equal(count,31102);
});
test("All 174 songs, references, and themes resolve",()=>{
  assert.equal(new Set(profiles.map(p=>p.file)).size,174);
  for (const p of profiles) {
    assert.ok(p.summary && p.refs.length && p.topics.length>=2);
    p.refs.forEach(passage);
    p.topics.forEach(k=>assert.ok(doctrines[k]?.gospel,k));
  }
  for (const line of sections) {
    const [label,topics]=line.split("|");
    passage(label);
    topics.split(" ").forEach(k=>assert.ok(doctrines[k] || k==="-",k));
  }
  for(const d of Object.values(doctrines)) assert.ok(d.gospel && d.response && d.moment && d.attribute,d.name);
});
const songs=profiles.map(({title},id)=>({id,title}));
function suggest(q,offline=false) {
  const p=passage(q);
  if (offline) delete p.affinity;
  return servicePlan(songs,{songs:[],sermonFocus:q},new Map(),p).suggestions;
}
test("Doctrine works without shared lyric words, distinguishes sections and survives missing vectors",()=>{
  assert.equal(suggest("Ro 8:12-17")[0].song.title,"Abba Padre");
  assert.equal(suggest("Ro 8:33-34")[0].song.title,"Ante el trono celestial");
  assert.ok(suggest("Ro 8:31-39").some(s=>s.song.title==="Él me sostendrá" && s.link.reference));
  assert.equal(suggest("Lm 3:22-23",true)[0].song.title,"Grande es tu fidelidad");
  assert.equal(suggest("1 Cr 1:4").length,0);
  assert.equal(suggest("Job 2:9").length,0);
  const chosen = songs.find(s=>s.title==="Su manto por el mío");
  const plan=servicePlan(songs,{songs:[{songId:chosen.id}]},new Map(),passage("2 Co 5:21"));
  assert.ok(!plan.gaps.includes("justificación"));
  assert.equal(plan.aligned,1);
});
