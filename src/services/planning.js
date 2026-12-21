import {resolveServices} from "./songHistory.js";
import {calendarDaysBetween} from "./rotationStats.js";
import {getScheduleStartDate,getEstimatedServiceEndDate} from "./dateUtils.js";

// Check both directions when editing a service between two scheduled weeks.
export function nearbyUses(schedules,current,songs=[]) {
  const nearby = new Map();
  if (!current.date) return nearby;
  for (const {schedule:service,songIds} of resolveServices(songs,schedules)) {
    if (current.id && current.id===service.id) continue;
    const offset = calendarDaysBetween(current.date,service.date);
    if (!(Math.abs(offset)<=7)) continue;
    for (const songId of songIds) {
      const days=nearby.get(songId) || new Set();
      days.add(offset);
      nearby.set(songId,days);
    }
  }
  return nearby;
}

export function previousUses(schedules, current, songs=[], now=new Date()) {
  const latest = new Map();
  if (!current.date) return latest;
  for (const {schedule:service,songIds} of resolveServices(songs,schedules)) {
    if ((current.id && current.id===service.id) || service.date>current.date) continue;
    const start=getScheduleStartDate(service);
    const end=getEstimatedServiceEndDate(service);
    if (!start || !end) continue;
    if (service.date===current.date && current.time && start>getScheduleStartDate(current)) continue;
    for (const id of songIds) {
      const previous=latest.get(id);
      if (previous && previous.start>=start) continue;
      latest.set(id,{date:service.date,days:calendarDaysBetween(service.date,current.date),
        start,planned:end>now,service});
    }
  }
  return latest;
}

export function rotationLabel(use) {
  if (!use) return ["Sin registro previo", "text-ink/60"];
  const d = use.days;
  return [d === 0 ? "Otro servicio ese día" : d + (d === 1 ? " día antes" : " días antes"),
    d < 15 ? "text-red-700 dark:text-red-300" : d <= 30 ? "text-amber-800 dark:text-amber-300" :
    d <= 90 ? "text-emerald-700 dark:text-emerald-300" : "text-blue-700 dark:text-blue-300"];
}

export function lyricSlides(sections) {
  const slides = [];
  for (const section of sections) {
    let lines = [];
    const flush = () => { if (lines.length) slides.push(lines.join("\n")); lines = []; };
    for (const line of (section.text || "").split(/\r?\n/)) {
      if (!line.trim()) { flush(); continue; }
      let current = "";
      for (const word of line.trim().split(/\s+/)) {
        if (current && current.length + 1 + word.length > 36) { lines.push(current); current = ""; }
        current = current ? current + " " + word : word;
      }
      lines.push(current);
      while (lines.length >= 4) slides.push(lines.splice(0,4).join("\n"));
    }
    flush();
  }
  return slides;
}

export function youtubeId(value) {
  try {
    const u = new URL(value);
    const id = u.hostname === "youtu.be" ? u.pathname.slice(1) :
      /^(www\.|music\.|m\.)?youtube\.com$/.test(u.hostname) ? u.searchParams.get("v") || u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1] : "";
    return /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}
