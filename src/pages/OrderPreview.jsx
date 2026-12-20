import { doctrines } from "../data/theology";
import { useState } from "react";
import { Button } from "../components/ui/Button";
import { rotationLabel } from "../services/planning";
import { alternatives, proximityLabel } from "../services/orderProposal";

export function OrderPreview({items,count,total,setRequested,nearby,close}) {
  return <section aria-label="Propuesta de cantos" className="space-y-2 text-sm text-ink dark:!text-white">
    <div className="flex items-center justify-between gap-2">
      <label className="font-semibold">Total de cantos
        <select className="ml-2 rounded-lg border border-ink/20 bg-white p-2 dark:bg-neutral-800 dark:!text-white"
          value={total} onChange={e=>setRequested(Number(e.target.value))}>
          {Array.from({length:Math.max(8-count,4)},(_,i)=>count+i+1).map(n=><option key={n}>{n}</option>)}
        </select>
      </label>
      <Button variant="subtle" onClick={close}>Volver</Button>
    </div>
    {count>0 && <p>Se conserva tu selección con sus notas.</p>}
    <ol className="max-h-64 overflow-y-auto rounded-xl bg-stonewash px-3">
      {items.map(({song,role,link,reason},i)=><li key={song.id} className="border-b border-ink/10 py-2 last:border-0 dark:border-white/15">
        <strong>{count+i+1}. {song.title}</strong>
        <span className="block text-xs">{role} · {link ? doctrines[link.profile.topics[0]].name : reason}</span>
        {nearby.has(song.id) && <span className="block text-xs font-semibold text-red-700 dark:text-red-300">Repetición · {proximityLabel(nearby.get(song.id))}</span>}
      </li>)}
    </ol>
    {items.length+count<total && <p className="text-xs" role="status">Faltan coincidencias para completar el orden. Puedes añadir otros cantos manualmente.</p>}
  </section>;
}

export function SongAlternatives({entry,songs,chosen,plan,latest,nearby,resting,replace}) {
  const [open,setOpen]=useState(false);
  const options=open ? alternatives(songs.find(s=>s.id===entry.songId),songs,chosen,plan,latest,nearby,resting) : [];
  return <div>
    <button type="button" aria-expanded={open} aria-label={"Cambiar " + entry.titleSnapshot}
      className="min-h-9 text-sm font-semibold text-ink underline underline-offset-4 dark:!text-white" onClick={()=>setOpen(!open)}>
      {open ? "Cerrar alternativas" : "Cambiar canto"}
    </button>
    {open && <div className="space-y-1">
      {options.map(({song,reason})=><Button key={song.id} className="w-full !justify-start text-left" variant="secondary"
        onClick={()=>{setOpen(false); replace(song);}}>
        <span>{song.title}<span className="block text-xs font-normal">{reason} · {rotationLabel(latest.get(song.id))[0]}</span></span>
      </Button>)}
      {!options.length && <p className="text-sm">Sin alternativas para este tema con la rotación actual.</p>}
    </div>}
  </div>;
}
