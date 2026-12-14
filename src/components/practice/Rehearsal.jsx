import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, FileText, Headphones } from "lucide-react";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Field";
import { SongExternalLinks } from "../ui/SongExternalLinks";

export function Rehearsal({ songs, storageKey, showKey, service }) {
  const [open, setOpen] = useState(false);
  const [pdfMode, setPdfMode] = useState(false);
  const [cursor, setCursor] = useState(0);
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
  const preview = song?.previewUrl || song?.pdfUrl;
  const showPreview = preview && (pdfMode || !sections.length);
  useEffect(() => {
    if (reading.current) reading.current.scrollTop = 0;
  }, [index, open]);
  if (!song) return null;

  const mark = () => {
    const next = checked ? done.filter(key => key !== keys[index]) : [...done, keys[index]];
    setDone(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep in memory. */ }
  };
  return <>
    <Button variant="light" onClick={() => setOpen(true)}><Headphones size={17}/>Ensayar · {completed}/{songs.length}</Button>
    <Modal open={open} title="Ensayo" panelClassName="rehearsal-panel" onClose={() => setOpen(false)} wide>
      <div className="rehearsal-layout flex max-h-[calc(100dvh-8rem)] flex-col gap-3 sm:max-h-[calc(100dvh-10rem)]">
        <div className="rehearsal-picker shrink-0 space-y-2">
          <div className="flex items-center justify-between gap-2 text-sm text-ink/70">
            <span className="truncate">{service}</span>
            <span className="shrink-0" aria-live="polite">{completed === songs.length ? "Ensayo completo" : completed + " de " + songs.length + " ensayados"}</span>
          </div>
          <div className="flex gap-1" aria-hidden="true">
            {keys.map((key, i) => <span key={i} className={"h-1.5 flex-1 rounded-full " + (done.includes(key) ? "bg-teal-600" : i === index ? "bg-brass" : "bg-ink/10")}/>)}
          </div>
          <Select aria-label="Canto del ensayo" value={index} onChange={e => setCursor(Number(e.target.value))}>
            {songs.map((s,i) => <option key={i} value={i}>{done.includes(keys[i]) ? "✓ " : ""}{i+1}. {s.title}</option>)}
          </Select>
        </div>
        <div className="rehearsal-reading min-h-0 space-y-4 overflow-y-auto overscroll-contain rounded-2xl bg-white p-4 text-ink sm:p-6" ref={reading}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="min-w-0 break-words text-2xl font-bold">{song.title}</h3>
            {showKey && <span className="rounded-xl bg-ink px-3 py-2 font-bold text-white">{song.capo > 0 ? "Capo " + song.capo + " · " + (song.mainKey || "—") + " → " + (song.keyWithCapo || "—") : "Tono " + (song.mainKey || song.keyWithCapo || "—")}</span>}
          </div>
          {(song.entry?.notes || song.notes) && <p className="whitespace-pre-wrap break-words rounded-xl bg-ink/5 p-3 text-sm">{song.entry?.notes || song.notes}</p>}
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            {preview && sections.length > 0 && <Button variant="secondary" aria-pressed={pdfMode} onClick={() => setPdfMode(!pdfMode)}>{pdfMode ? "Ver letra" : "Ver PDF"}</Button>}
            {preview && <a href={song.pdfUrl || preview} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white"><FileText size={16}/>Abrir PDF</a>}
            <SongExternalLinks youtubeUrl={song.youtubeUrl} spotifyUrl={song.spotifyUrl} songTitle={song.title} compact={false}/>
          </div>
          {showPreview && <iframe key={preview} src={preview} title={"Acordes de " + song.title} className="h-[48dvh] w-full rounded-xl border border-ink/10"/>}
          {!showPreview && sections.map((part,i) => <section key={i}>
            <h4 className="text-sm font-bold text-brass">{part.type}</h4>
            <p className="mt-2 whitespace-pre-wrap break-words text-xl leading-relaxed">{part.text}</p>
          </section>)}
          {!sections.length && !preview && <p className="text-sm text-ink/65">Letra y PDF pendientes.</p>}
        </div>
        <div className="rehearsal-footer shrink-0 space-y-2">
          <div className="grid grid-cols-[44px_1fr_44px] gap-2">
            <Button variant="secondary" className="!p-0" aria-label="Canto anterior" disabled={!index} onClick={() => setCursor(index-1)}><ChevronLeft size={20}/></Button>
            <Button aria-pressed={checked} variant={checked ? "secondary" : "primary"} onClick={mark}>{checked && <Check size={16}/>}{checked ? "Ensayado" : "Marcar ensayado"}</Button>
            <Button variant="secondary" className="!p-0" aria-label="Canto siguiente" disabled={index === songs.length - 1} onClick={() => setCursor(index+1)}><ChevronRight size={20}/></Button>
          </div>
          {songs[index+1] && <p className="truncate text-sm font-medium text-ink">Sigue · {songs[index+1].title}</p>}
          <p className="text-xs text-ink/65">Progreso personal en esta pestaña.</p>
        </div>
      </div>
    </Modal>
  </>;
}
