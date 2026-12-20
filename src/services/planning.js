function validService(service,current) {
  return !(current.id && current.id === service.id) && service.date &&
    !service.deleted && service.active !== false && !service.relatedEntityDeleted &&
    !/^(cancelad[oa]|cancelled|canceled|suspendid[ao])$/i.test(service.status?.trim());
}

// Check both directions when editing a service between two scheduled weeks.
export function nearbyUses(schedules,current) {
  const nearby = new Map();
  if (!current.date) return nearby;
  for (const service of schedules) {
    if (!validService(service,current)) continue;
    const offset = Math.round((Date.parse(service.date)-Date.parse(current.date))/86400000);
    if (!(Math.abs(offset)<=7)) continue;
    for (const {songId} of service.songs || []) {
      if (!songId) continue;
      const days=nearby.get(songId) || new Set();
      days.add(offset);
      nearby.set(songId,days);
    }
  }
  return nearby;
}

export function previousUses(schedules, current) {
  const latest = new Map();
  if (!current.date) return latest;
  for (const service of schedules) {
    if (!validService(service,current) || service.date > current.date) continue;
    for (const entry of service.songs || []) {
      if (!entry.songId || latest.get(entry.songId)?.date >= service.date) continue;
      latest.set(entry.songId, { date: service.date, days: Math.round((Date.parse(current.date)-Date.parse(service.date))/86400000) });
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
