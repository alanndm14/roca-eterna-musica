import { ScorePages, useReadingGestures } from "./ScorePages";
import { scoreBlob, scoreUrl } from "../../services/rehearsalCache";
import { forwardRef, useImperativeHandle, useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, ExternalLink, Headphones, Maximize2, Minimize2 } from "lucide-react";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Field";
import { SongExternalLinks } from "../ui/SongExternalLinks";

export const Rehearsal = forwardRef(function Rehearsal({ songs, storageKey, showKey }, ref) {
  const [open, setOpen] = useState(false);
  const [pdfMode, setPdfMode] = useState(true);
  const [cursor, setCursor] = useState(()=>{
    try {
      const id=localStorage.getItem(storageKey+":last");
      return Math.max(0,songs.findIndex(s=>(s.songId || s.title)===id));
    } catch { return 0; }
  });
  const [quiet,setQuiet]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const ownsScreen=useRef(false);
  const [done, setDone] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      return Array.isArray(saved) ? saved : [];
    } catch { return []; }
  });
  const reading = useRef(null);
  const index = Math.min(cursor, songs.length - 1);
  const song = songs[index];
  const occurrences = new Map();
  const keys = songs.map(s => {
    const id = s.songId || s.title;
    const occurrence = (occurrences.get(id) || 0) + 1;
    occurrences.set(id, occurrence);
    return JSON.stringify([id, s.mainKey, s.capo, s.keyWithCapo, occurrence]);
  });
  const completed = keys.filter(key => done.includes(key)).length;
  const checked = done.includes(keys[index]);
  const sections = (song?.full?.lyricsSections || []).filter(section => section.text?.trim());
  const local=song && scoreUrl(song);
  const preview = song?.previewUrl || song?.pdfUrl || local;
  const nextUrl=songs[index+1] && scoreUrl(songs[index+1]);
  const close=()=>{
    setQuiet(false);
    setExpanded(false);
    setOpen(false);
    if (ownsScreen.current && document.fullscreenElement) document.exitFullscreen?.().catch(()=>{});
    ownsScreen.current=false;
  };
  const full=async()=>{
    setExpanded(!expanded);
    try {
      if (expanded && ownsScreen.current && document.fullscreenElement) await document.exitFullscreen();
      else if (!expanded && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        ownsScreen.current=true;
      }
    } catch { /* The edge-to-edge layout also works without native fullscreen. */ }
  };
  useReadingGestures(reading,open,index,delta=>setCursor(Math.max(0,Math.min(songs.length-1,index+delta))),()=>setQuiet(v=>!v));
  useEffect(()=>{
    if (!open || !song) return;
    try {localStorage.setItem(storageKey+":last",song.songId || song.title);} catch { /* optional */ }
    if (nextUrl) scoreBlob(nextUrl).catch(()=>{});
  },[open,song,storageKey,nextUrl]);
  useEffect(()=>{
    if (!open) return;
    let lock,stopped=false,requesting=false;
    const wake=async()=>{
      if (!navigator.wakeLock || document.hidden || requesting || (lock && !lock.released)) return;
      requesting=true;
      try {
        lock=await navigator.wakeLock.request("screen");
        if (stopped) await lock.release();
      } catch { /* Device policy may prevent keeping the screen awake. */ }
      finally { requesting=false; }
    };
    const changed=()=>{ if (!document.fullscreenElement) {setExpanded(false);ownsScreen.current=false;} };
    wake();
    document.addEventListener("visibilitychange",wake);
    document.addEventListener("fullscreenchange",changed);
    return ()=>{
      stopped=true;
      lock?.release().catch(()=>{});
      document.removeEventListener("visibilitychange",wake);
      document.removeEventListener("fullscreenchange",changed);
      if (ownsScreen.current && document.fullscreenElement) document.exitFullscreen?.().catch(()=>{});
      ownsScreen.current=false;
    };
  },[open]);
  const showPreview = preview && (pdfMode || !sections.length);
  useEffect(() => {
    if (reading.current) reading.current.scrollTop = 0;
  }, [index, open]);
  useImperativeHandle(ref, () => ({
    openSong(position) {
      setCursor(position);
      setPdfMode(true);
      setOpen(true);
    }
  }), []);
  useEffect(() => {
    if (!open) return;
    const change = event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
          event.target.closest?.("select,input,textarea,[contenteditable]")) return;
      const step = ["ArrowRight","PageDown"].includes(event.key) ? 1 : ["ArrowLeft","PageUp"].includes(event.key) ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      setCursor(Math.max(0,Math.min(songs.length - 1, index + step)));
    };
    window.addEventListener("keydown", change);
    return () => window.removeEventListener("keydown", change);
  }, [open, index, songs.length]);
  if (!song) return null;
  const notes = song.entry?.notes || song.notes;
  const tone = song.capo > 0 ? "Capo " + song.capo + " · " + (song.mainKey || "—") + " → " + (song.keyWithCapo || "—") : "Tono " + (song.mainKey || song.keyWithCapo || "—");

  const mark = () => {
    const next = checked ? done.filter(key => key !== keys[index]) : [...done, keys[index]];
    setDone(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep in memory. */ }
  };
  return <>
    <Button variant="light" data-tour="service-pdfs" onClick={() => setOpen(true)}>
      <Headphones size={18}/>Ensayar{completed ? " · " + completed + "/" + songs.length : ""}
    </Button>
    <Modal open={open} title={"Ensayo · " + (index+1) + " de " + songs.length}
      panelClassName={"stand-panel flex flex-col "+(expanded || quiet ? "stand-full " : "")+(quiet ? "stand-quiet" : "")} contentClassName="min-h-0 flex-1" onClose={close} wide>
      <div className="stand-body flex h-full flex-col gap-2">
        <div className="flex shrink-0 items-center gap-2">
          <Select className="min-w-0 flex-1 font-semibold" aria-label="Canto del ensayo" value={index} onChange={e => setCursor(Number(e.target.value))}>
            {songs.map((s,i) => <option key={i} value={i}>{done.includes(keys[i]) ? "✓ " : ""}{i+1}. {s.title}</option>)}
          </Select>
          <Button variant="subtle" className="!px-3" onClick={full} aria-label={expanded ? "Salir de pantalla completa" : "Pantalla completa del atril"}>
            {expanded ? <Minimize2 size={18}/> : <Maximize2 size={18}/>}
          </Button>
          {showKey && <span className="rounded-lg bg-ink px-2 py-2 text-sm font-semibold text-white">{tone}</span>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 empty:hidden">
          {preview && sections.length > 0 && <Button variant="secondary" onClick={() => setPdfMode(!pdfMode)}>{pdfMode ? "Ver letra" : "Ver PDF"}</Button>}
          {preview && navigator.onLine && <a href={song.pdfUrl || preview} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-ink" title="Abrir PDF en otra pestaña"><ExternalLink size={16}/>Abrir aparte</a>}
          {navigator.onLine && <SongExternalLinks youtubeUrl={song.youtubeUrl} spotifyUrl={song.spotifyUrl} songTitle={song.title}/>}
        </div>
        {notes && <p className="max-h-[12dvh] shrink-0 overflow-auto whitespace-pre-wrap break-words text-sm text-ink/70">{notes}</p>}
        <div data-reading ref={reading} className="stand-reader min-h-0 flex-1 overflow-auto rounded-xl">
          <div className="stand-paper">
          {showPreview && local && <ScorePages key={local} url={local} title={song.title} fallback={preview}/>}
          {showPreview && !local && navigator.onLine && <iframe key={preview} src={preview} title={"Acordes de " + song.title} className="block h-full w-full"/>}
          {!showPreview && sections.map((part,i) => <section key={i} className="p-4">
            <h4 className="text-sm font-bold text-brass">{part.type}</h4>
            <p className="mt-2 whitespace-pre-wrap break-words text-xl leading-relaxed">{part.text}</p>
          </section>)}
          {showPreview && !local && !navigator.onLine && <p className="p-4">Este PDF externo requiere conexión.</p>}
          {!sections.length && !preview && <p className="p-4 text-sm">Letra y PDF pendientes.</p>}
          </div>
        </div>
        {quiet && <button type="button" aria-label="Mostrar controles" onClick={()=>setQuiet(false)} className="stand-reveal">{index+1} / {songs.length}</button>}
        <div data-controls className="shrink-0 space-y-1">
          <div className="grid grid-cols-[44px_1fr_44px] gap-2">
            <Button variant="secondary" className="!p-0" aria-label="Canto anterior" disabled={!index} onClick={() => setCursor(index-1)}><ChevronLeft size={20}/></Button>
            <Button aria-pressed={checked} variant={checked ? "secondary" : "primary"} onClick={mark}>{checked && <Check size={16}/>}{checked ? "Ensayado" : "Marcar ensayado"}</Button>
            <Button variant="secondary" className="!p-0" aria-label="Canto siguiente" disabled={index === songs.length - 1} onClick={() => setCursor(index+1)}><ChevronRight size={20}/></Button>
          </div>
          {songs[index+1] && <p className="truncate text-sm font-medium text-ink">Sigue · {songs[index+1].title}</p>}

        </div>
      </div>
    </Modal>
  </>;
});
