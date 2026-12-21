import test from "node:test";
import assert from "node:assert/strict";
import { previousUses, nearbyUses, rotationLabel } from "./planning.js";
import { getRecordedServices, getRecordedSongUsage } from "./songHistory.js";
import { summarizeRotation } from "./rotationStats.js";

const now = new Date(2026, 11, 20, 23);
const songs = [{id:"a",title:"Al mundo paz / Hay libertad"},{id:"b",title:"Al mundo paz (Él llegó)"}];
const service = (date,time,serviceLabel="Domingo AM") => ({
  id:date+time, date, time, serviceLabel, songs:[{songId:"a"},{songId:"a"}]
});

test("Exclude youth from rotation and keep same-day repeats outside GAP",()=>{
  const am=service("2026-08-02","11:00");
  const list=[am,am,service(am.date,"17:00","Domingo PM"),
    service("2026-08-08","18:00","Jóvenes"),service("2026-08-26","19:00","Oración"),
    {...service("2026-08-30","11:00"),status:"cancelado"},service("2026-12-27","11:00")];
  const stats=summarizeRotation(songs,getRecordedServices(songs,list,now),{startDate:"2026-08-01"});
  assert.equal(getRecordedSongUsage(songs,list,now).get("a").count,3);
  assert.equal(stats.monthly.get("a")["2026-08"],3);
  assert.equal(stats.monthlyServices.get("a").get("2026-08").length,3);
  assert.deepEqual([stats.sameDay.length,stats.gapCount,stats.medianDays],[1,1,24]);
  const target={date:"2026-08-10"};
  assert.equal(previousUses(list,target,songs,now).get("a").days,8);
  assert.equal(nearbyUses(list,target,songs).has("a"),false);
});

test("Calendar days distinguish versions, exclude self and show later services separately",()=>{
  const target=service("2026-12-27","09:00");
  const list=[target,service("2026-12-20","11:00:00"),service(target.date,"17:00"),
    service("2027-01-03","11:00"),
    {...service("2026-12-09","19:00"),songs:[{titleSnapshot:songs[1].title}]}];
  const last=previousUses(list,target,songs,now);
  assert.equal(last.get("a").days,7);
  assert.equal(last.get("b").days,18);
  assert.deepEqual(nearbyUses(list,target,songs).get("a"),new Set([-7,0,7]));
  assert.equal(previousUses(list,{date:"2026-12-28"},songs,now).get("a").planned,true);
});

test("Color boundaries agree with planning help",()=>{
  for(const [days,color] of [[0,"red"],[14,"red"],[15,"amber"],[30,"amber"],[31,"emerald"],[90,"emerald"],[91,"blue"]])
    assert.ok(rotationLabel({days})[1].includes(color));
});
