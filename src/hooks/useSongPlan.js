import {useState,useEffect,useMemo} from "react";
import { parseReference, loadPassage } from "../services/bible";
import { indexLyrics } from "../services/lyricMatch";
import pdfWords from "../data/pdfWords.json";
import { servicePlan } from "../services/servicePlan";
import { nearbyUses, previousUses } from "../services/planning";

export function useSongPlan(songs,schedules,schedule) {
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{
    const t=setInterval(()=>setNow(new Date()),60000);
    return ()=>clearInterval(t);
  },[]);
  const nearby = useMemo(()=>nearbyUses(schedules,schedule,songs),[schedules,songs,schedule.date,schedule.id]);
  const latest = useMemo(() => previousUses(schedules, schedule,songs,now), [schedules,songs,schedule.date,schedule.time,schedule.id,now]);
  const focusInput = schedule.sermonFocus?.trim() || "";
  const reference = useMemo(() => parseReference(focusInput), [focusInput]);
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    if (!reference?.id) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await loadPassage(reference);
        if (active) setLoaded({reference, result});
      } catch {
        if (active) setLoaded({reference, result:{error:"No se pudo cargar el libro. Revisa tu conexión o pega el texto."}});
      }
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [reference]);
  const passage = reference?.error ? reference : !reference ? null :
    loaded?.reference === reference ? loaded.result : {loading:true};
  const lyricIndex = useMemo(() => indexLyrics(songs,pdfWords), [songs]);
  const plan = useMemo(() => servicePlan(songs, schedule, latest, passage, lyricIndex),
    [songs, schedule.songs, focusInput, schedule.date, latest, passage, lyricIndex]);
  return {nearby,latest,plan,passage,lyricIndex};
}
