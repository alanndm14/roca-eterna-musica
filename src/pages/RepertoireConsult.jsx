import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Check, Plus, Share2 } from "lucide-react";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Field";
import { RotationHelp, RotationHint } from "../components/smart/RotationHint";
import { useSongPlan } from "../hooks/useSongPlan";
import { normalizeSearchText } from "../services/songUtils";
import { todayString } from "../services/dateUtils";
import { doctrines } from "../data/theology";

function Consultation({songs,schedules,selection,startList,canEdit}) {
  const navigate=useNavigate();
  const {saved,change,available}=selection;
  const [focus,setFocus]=useState(saved.focus || "");
  const [date,setDate]=useState(saved.date && saved.date>=todayString() ? saved.date : todayString());
  const [ids,setIds]=useState(saved.ids || []);
  const [sources,setSources]=useState(saved.sources || {});
  const [list,setList]=useState(startList);
  const [rest,setRest]=useState(false);
  const [filter,setFilter]=useState("");
  const [notice,setNotice]=useState("");
  const [limit,setLimit]=useState(15);
  const [manual,setManual]=useState(false);
  const entries=useMemo(()=>[],[]);
  const catalog=useMemo(()=>songs.filter(s=>!s.deleted && s.active!==false),[songs]);
  const {plan,latest,nearby,passage}=useSongPlan(catalog,schedules,{date:date || todayString(),time:"23:59",sermonFocus:focus,songs:entries});
  const selected=ids.map(id=>catalog.find(s=>s.id===id)).filter(Boolean);
  useEffect(()=>{
    setNotice("");setManual(false);
    change({focus,date,ids,sources});
  },[focus,date,ids,sources,change]);
  useEffect(()=>setLimit(15),[focus,filter,rest]);
  const bySong=new Map(plan.suggestions.map(s=>[s.song.id,s]));
  const query=normalizeSearchText(filter);
  const hits=focus.trim() ? plan.suggestions.map(s=>s.song) : catalog;
  const results=list ? selected : hits.filter(song=>
    (!rest || (latest.get(song.id)?.days ?? Infinity)>30) &&
    (!query || normalizeSearchText([song.title,song.mainTheme,...(song.otherThemes||[]),song.artistOrSource,song.mainKey,song.category].join(" ")).includes(query)));
  const topics=[...new Set(selected.map(s=>sources[s.id]).filter(Boolean))];
  const text=["Propuesta de cantos"+(topics.length ? " · "+topics.join(" / ") : ""),...selected.map((s,i)=>(i+1)+". "+s.title)].join("\n");
  const share=async(copyOnly=false)=>{
    try {
      if (!copyOnly && navigator.share) await navigator.share({text});
      else {await navigator.clipboard.writeText(text);setNotice("Lista copiada. Puedes pegarla en el chat del pastor.");}
    } catch(e) {if (e.name!=="AbortError") setManual(true);}
  };
  return <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden text-sm text-ink dark:!text-white">
    <div className="flex gap-2">
      <Button className="flex-1" variant={!list?"primary":"subtle"} onClick={()=>setList(false)}>Consultar</Button>
      <Button className="flex-1" variant={list?"primary":"subtle"} onClick={()=>setList(true)}>Mi lista · {selected.length}</Button>
    </div>
    {!list && <Input autoFocus aria-label="Pasaje o tema" placeholder="Pasaje, tema o texto · Romanos 8:31-39" value={focus} maxLength={600} onChange={e=>setFocus(e.target.value)}/>}
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1" key={String(list)+focus+filter+rest}>
      {!list ? <>
        <div role="status" className="mb-2 text-sm font-semibold">
          {passage?.error || (passage?.loading ? "Consultando…" : [passage?.label,...plan.focus.slice(0,4)].filter(Boolean).join(" · "))}
        </div>
        {passage?.text && <details className="mb-2"><summary className="cursor-pointer text-xs font-semibold">Leer pasaje · RV1909</summary>
          <p className="mt-2 max-h-40 overflow-y-auto leading-relaxed">{passage.text}</p></details>}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label>Fecha de referencia <input type="date" className="rounded-lg border border-ink/20 bg-transparent p-2 dark:border-white/25" value={date} onChange={e=>setDate(e.target.value)} onBlur={()=>{if(!date)setDate(todayString());}}/></label>
          <label className="flex items-center gap-1 py-2"><input type="checkbox" checked={rest} onChange={e=>setRest(e.target.checked)}/>Más de 30 días o sin registro</label>
        </div>
        <RotationHelp date={date || todayString()}/>
      </> : <p className="mb-2">{available ? "Tu lista queda guardada en este dispositivo." : "Almacenamiento bloqueado. Copia tu lista antes de salir."} Puedes combinar varios pasajes.</p>}
      {!results.length && !passage?.loading && <p className="py-4">{list ? "Elige cantos en Consultar." : "Sin resultados. Prueba otro tema o ajusta los filtros."}</p>}
      {results.slice(0,list ? results.length : limit).map(song=>{
        const selected=ids.includes(song.id), item=bySong.get(song.id);
        return <article key={song.id} className="border-b border-ink/10 py-3 dark:border-white/15">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <strong className="block text-base">{song.title}</strong>
              <p className="my-1 text-sm">{item?.reason || song.mainTheme}</p>
              <RotationHint use={latest.get(song.id)} nearby={nearby.get(song.id)}/>
            </div>
            <Button variant={selected?"primary":"secondary"} className="shrink-0 !px-3" aria-label={(selected?"Quitar ":"Elegir ")+song.title} aria-pressed={selected}
              onClick={()=>{
                if (!selected) setSources(old=>({...old,[song.id]:focus.trim()}));
                setIds(old=>selected ? old.filter(id=>id!==song.id) : [...old,song.id]);
              }}>
              {selected ? <Check size={18}/> : <Plus size={18}/>}
            </Button>
          </div>
          {item?.link && <details className="mt-1 text-xs leading-5">
            <summary className="cursor-pointer font-semibold">¿Por qué este canto?</summary>
            <p>{item.link.profile.topics.map(t=>doctrines[t].name).join(" · ")}</p>
            <p>{item.link.topic.message}. {item.link.topic.gospel}</p>
            <p>{item.link.topic.moment} · {item.link.topic.response}</p>
            <p>Para comparar · {item.link.profile.refs.join(" · ")}</p>
          </details>}
        </article>;
      })}
      {!list && results.length>limit && <Button variant="subtle" className="mt-2 w-full" onClick={()=>setLimit(n=>n+20)}>Ver más · {results.length-limit} restantes</Button>}
      {list && selected.length>0 && <Button variant="subtle" className="mt-2" onClick={()=>{if(confirm("¿Vaciar tu preselección?"))setIds([]);}}>Vaciar lista</Button>}
    </div>
    {!list && <Input aria-label="Filtrar resultados" value={filter} placeholder="Filtrar por título, tema o tono" onChange={e=>setFilter(e.target.value)}/>}
    {notice && <p role="status">{notice}</p>}
    {manual && <textarea readOnly aria-label="Texto para copiar" className="h-24 p-2" value={text} onFocus={e=>e.target.select()}/>}
    {list && canEdit && selected.length>0 && <Button onClick={()=>navigate("/programacion?action=lista",{state:{picked:selected.map(s=>s.id),date,focus:topics.length>1 ? "" : topics[0] || focus}})}>Crear programación con esta lista</Button>}
    {selected.length>0 && <div className="flex gap-2">
      {list && <Button variant="secondary" onClick={()=>share(true)}>Copiar</Button>}
      <Button className="flex-1" onClick={()=>share()}><Share2 size={16}/>Compartir lista · {selected.length}</Button>
    </div>}
  </div>;
}

export function RepertoireConsult({songs,schedules,selection,canEdit,initial=false}) {
  const [open,setOpen]=useState(initial);
  const [startList,setStartList]=useState(false);
  return <>
    <Button variant="secondary" className="mt-3 w-full sm:w-auto" onClick={()=>{setStartList(false);setOpen(true);}}><BookOpen size={17}/>Consultar por pasaje</Button>
    {!open && selection.saved.ids.length>0 && <Button className="mt-3 sm:ml-2" onClick={()=>{setStartList(true);setOpen(true);}}>Mi lista · {selection.saved.ids.length}</Button>}
    <Modal open={open} title="Cantos por pasaje" centered onClose={()=>setOpen(false)}
      panelClassName="flex h-[87dvh] flex-col" contentClassName="flex min-h-0 flex-1 flex-col">
      {open && <Consultation songs={songs} schedules={schedules} selection={selection} startList={startList} canEdit={canEdit}/>}
    </Modal>
  </>;
}
