import { getPastSchedules, isCountableSchedule } from "./dateUtils.js";
import { normalizeSearchText, stripAccents } from "./songUtils.js";

const cancelledStatuses = new Set(["cancelado", "cancelada", "canceled", "cancelled", "suspendido", "suspendida"]);
const shortDate = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const relativeTime = new Intl.RelativeTimeFormat("es-MX");
const dayMs = 24 * 60 * 60 * 1000;
const titleKey = (title) => stripAccents(title || "").trim().toLowerCase();

export function isActiveService(schedule) {
  return Boolean(schedule?.date && isCountableSchedule(schedule) && !schedule.deleted && schedule.active !== false
    && !schedule.relatedEntityDeleted && !cancelledStatuses.has(normalizeSearchText(schedule.status)));
}

export function resolveServices(songs, schedules) {
  const byId = new Map(songs.map((song) => [song.id, song]));
  const idsByTitle = new Map();
  songs.forEach((song) => {
    const title = titleKey(song.title);
    if (!title || !song.id) return;
    idsByTitle.set(title, idsByTitle.has(title) ? null : song.id);
  });

  // Verified historical names. Prefer explicit IDs and current titles.
  for (const [oldName, currentName] of [
    ["consumado en la cruz", "consumado todo en la cruz"],
    ["sublime gracia", "sublime gracia (ya libre soy)"]
  ]) {
    if (!idsByTitle.has(oldName)) idsByTitle.set(oldName, idsByTitle.get(currentName));
  }
  const seen = new Set();
  return schedules
    .filter(isActiveService)
    .filter(schedule=>{
      if (!schedule.id) return true;
      if (seen.has(schedule.id)) return false;
      seen.add(schedule.id);
      return true;
    })
    .map((schedule) => {
      const songIds = new Set();
      const unresolved = new Set();
      for (const entry of schedule.songs || []) {
        const title = titleKey(entry.titleSnapshot || entry.title);
        const id = byId.get(entry.songId)?.id ?? idsByTitle.get(title) ?? (songs.length ? null : entry.songId);
        if (id != null && id!=="") songIds.add(id);
        else unresolved.add(entry.songId || title);
      }
      return { schedule, songIds, unresolvedCount: unresolved.size };
    });
}

export function getRecordedServices(songs,schedules,now=new Date()) {
  return resolveServices(songs,getPastSchedules(schedules,now));
}

export function getRecordedSongUsage(songs, schedules, now = new Date()) {
  const usage = new Map();
  getRecordedServices(songs, schedules, now).forEach(({ schedule, songIds }) => {
    songIds.forEach((id) => {
      const previous = usage.get(id);
      usage.set(id, { count: (previous?.count || 0) + 1, lastDate: previous?.lastDate || schedule.date });
    });
  });
  return usage;
}

export function formatSongLastSung(date, today) {
  const timestamp = Date.parse(date);
  const days = Math.round((Date.parse(today) - timestamp) / dayMs);
  let relative = "hoy";
  if (days >= 365) relative = relativeTime.format(-Math.floor(days / 365), "year");
  else if (days >= 30) relative = relativeTime.format(-Math.floor(days / 30), "month");
  else if (days > 0) relative = relativeTime.format(-days, "day");
  return `${relative} · ${shortDate.format(timestamp)}`;
}
