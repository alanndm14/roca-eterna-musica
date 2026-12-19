import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Modal } from "../ui/Modal";
import { normalizeSearchText } from "../../services/songUtils";
import { getVisibleNavItems } from "./navigation";

export function QuickFind({ songs, profile }) {
  const [open,setOpen] = useState(false);
  const [query,setQuery] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    const key = e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown",key);
    return () => window.removeEventListener("keydown",key);
  },[]);
  const term = normalizeSearchText(query.trim());
  const pages = getVisibleNavItems(profile).filter(p => normalizeSearchText(p.label + " " + (p.keywords || "")).includes(term));
  const results = open && term ? songs.filter(s => normalizeSearchText([s.title,s.artistOrSource,s.mainTheme,...(s.otherThemes || []),s.pdfSearchText,s.lyricsText,s.pdfOcrText].join(" ")).includes(term))
    .sort((a,b) => Number(normalizeSearchText(b.title).includes(term))-Number(normalizeSearchText(a.title).includes(term))).slice(0,15) : [];
  const close = () => { setOpen(false); setQuery(""); };
  const go = path => { close(); navigate(path); };
  return <>
    <button type="button" aria-label="Buscar cantos y secciones" title="Buscar · Ctrl K" onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink/5 px-3"><Search size={19}/><span className="hidden items-center gap-10 text-sm text-ink/70 lg:flex">Buscar <kbd className="rounded-md border border-ink/15 px-1.5 text-xs dark:border-white/20">Ctrl K</kbd></span></button>
    <Modal open={open} title="Buscar" onClose={close}>
      <input autoFocus placeholder="Título, letra, tema o sección" aria-label="Buscar en toda la aplicación" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter" && term && (pages.length || results.length)) go(pages[0]?.path || "/repertorio/"+results[0].id);}} className="w-full rounded-xl border border-ink/15 bg-white p-3 text-ink"/>
      <div className="mt-3 max-h-[55dvh] overflow-auto">
        {pages.map(p=><button key={p.path} onClick={()=>go(p.path)} className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-brass/10"><p.icon size={18}/>{p.label}</button>)}
        {results.map(s=><button key={s.id} onClick={()=>go("/repertorio/"+s.id)} className="block w-full rounded-xl p-3 text-left hover:bg-brass/10"><b>{s.title}</b> <small>{s.artistOrSource}</small></button>)}
        {!pages.length && !results.length && <p className="p-3">Sin coincidencias</p>}
      </div>
    </Modal>
  </>;
}
