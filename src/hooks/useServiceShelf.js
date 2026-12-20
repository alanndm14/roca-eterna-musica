import { useEffect } from "react";
import { useMusicData } from "./useMusicData";
import { resolveScheduleSongs } from "../services/scheduleSongSync";
import { shouldShowMusicalKeyForUser } from "../services/memberPresentation";
import { readShelf, shelfKey, snapshotService, scoreBlob } from "../services/rehearsalCache";

// Refresh previously opened services only after all live collections are confirmed.
export function useServiceShelf(profile) {
  const {initialLoad,songs,schedules,settings}=useMusicData();
  const uid=profile?.uid, showKey=shouldShowMusicalKeyForUser(profile);
  useEffect(()=>{
    if (!uid || initialLoad?.source!=="server" || !initialLoad.ready) return;
    const old=readShelf(uid);
    if (!old.length) return;
    const updated=[];
    for (const saved of old) {
      const service=schedules.find(s=>s.id===saved.id);
      if (!service || service.deleted || service.active===false || /^cancel/i.test(service.status || "")) continue;
      const order=resolveScheduleSongs(service,songs,settings.keyPreference || "sharps");
      const item=snapshotService(service,order,showKey,service.serviceLabel || saved.label,saved.storageKey);
      for (const song of item.songs) {
        if (song.pdfUrl && !saved.songs.some(s=>s.pdfUrl===song.pdfUrl)) scoreBlob(song.pdfUrl,true).catch(()=>{});
      }
      updated.push(item);
    }
    if (JSON.stringify(old)!==JSON.stringify(updated)) {
      try {localStorage.setItem(shelfKey(uid),JSON.stringify(updated));} catch { /* Keep last readable copy. */ }
    }
  },[uid,showKey,initialLoad,songs,schedules,settings.keyPreference]);
}
