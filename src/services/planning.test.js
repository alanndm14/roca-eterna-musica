import { test } from "node:test";
import assert from "node:assert/strict";
import { previousUses, rotationLabel, youtubeId, lyricSlides } from "./planning.js";
import { summarizeRotation } from "./rotationStats.js";

const service = (id,date,extra={}) => ({id,date,songs:[{songId:"a"}],...extra});
test("Programación excluye el propio servicio, cancelados y futuros", () => {
  const plan = service("plan","2026-12-14");
  const uses = previousUses([plan,service("b","2026-12-13",{status:"Cancelado"}),service("c","2026-12-15"),service("d","2026-11-14")],plan);
  assert.equal(uses.get("a").days,30);
  assert.equal(rotationLabel(uses.get("a"))[0],"30 días antes");
  assert.equal(previousUses([service("e",plan.date)],plan).get("a").days,0);
});
test("Mapa, motivos y repeticiones por servicio", () => {
  const entries = [service("b","2026-12-14",{songs:[{songId:"a",repeatReason:"Predicación"}]}),service("a","2026-11-14")];
  const summary = summarizeRotation([{id:"a",title:"Canto"}],entries.map(schedule => ({schedule,songIds:new Set(["a"]),unresolvedCount:0})),{startDate:"2026-01-01"});
  assert.equal(summary.monthlyRepeats[0].reason,"Predicación");
  assert.equal(summary.shortRepeats.length,0);
  assert.deepEqual(summary.monthly.get("a"),{"2026-11":1,"2026-12":1});
});
test("Enlaces y cortes de láminas", () => {
  assert.equal(youtubeId("https://youtu.be/1234567890A?si=x"),"1234567890A");
  assert.equal(youtubeId("https://example.org/watch?v=1234567890A"),null);
  assert.deepEqual(lyricSlides([{text:"A\nB\nC\nD\nE\n\nF"},{text:"G"}]),["A\nB\nC\nD","E","F","G"]);
});
