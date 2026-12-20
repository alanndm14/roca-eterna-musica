import { useState } from "react";
import { Copy, MoreHorizontal, Pencil, Printer, Share2, Trash2 } from "lucide-react";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { useMusicData } from "../../hooks/useMusicData";
import { readShelf, shelfKey } from "../../services/rehearsalCache";

export function ServiceActions({schedule,songs,label,children}) {
  const {canEdit,canDelete,profile}=useAuth();
  const {deleteSchedule}=useMusicData();
  const navigate=useNavigate();
  const [open,setOpen]=useState(false);
  const [fallback,setFallback]=useState(false);
  const [message,setMessage]=useState("");
  const order=[label,"",...songs.map((s,i)=>(i+1)+". "+s.title)].join("\n");
  const share=async()=>{
    const url=location.origin+location.pathname+"#/servicios?"+new URLSearchParams({schedule:schedule.id,view:"servicio"});
    try {
      if(navigator.share) await navigator.share({title:label,text:order,url});
      else {
        await navigator.clipboard.writeText(order+"\n"+url);
        setMessage("Orden y enlace copiados");
        setTimeout(()=>setMessage(""),3500);
      }
    } catch(e) { if (e.name!=="AbortError") setFallback(url); }
  };
  const print=()=>{
    const w=window.open("","_blank");
    if (!w) {setMessage("Permite las ventanas emergentes para imprimir.");return;}
    w.document.title=label;
    const list=w.document.createElement("main");
    list.style.cssText="white-space:pre-wrap;font:18pt/1.75 system-ui;padding:6vw";
    list.textContent=order;
    w.document.body.append(list);
    w.focus();
    w.print();
  };
  const edit=action=>navigate("/programacion?"+new URLSearchParams({schedule:schedule.id,action}));
  const remove=async()=>{
    if (!confirm("¿Eliminar "+label+"?")) return;
    try {
      await deleteSchedule(schedule.id);
      try {localStorage.setItem(shelfKey(profile.uid),JSON.stringify(readShelf(profile.uid).filter(s=>s.id!==schedule.id)));} catch { /* unavailable */ }
      setOpen(false);
      navigate("/programacion",{replace:true});
    } catch {setMessage("No se pudo eliminar el servicio.");}
  };
  return <>
    <Button variant="light" onClick={share}><Share2 size={16}/>Compartir</Button>
    <Button variant="light" className="service-overflow" aria-label="Más opciones del servicio" onClick={()=>setOpen(true)}><MoreHorizontal size={20}/></Button>
    {message && <span role="status" className="w-full text-sm">{message}</span>}
    <Modal open={open} title="Más opciones" onClose={()=>setOpen(false)} centered contentClassName="overflow-y-auto">
      <div className="service-actions space-y-2" onClick={e=>{if(e.target.closest("button[data-dismiss]"))setOpen(false);}}>
        <p className="mb-3 text-sm text-ink dark:!text-white">{label}</p>
        <Button variant="secondary" onClick={print}><Printer size={17}/>Imprimir orden del servicio</Button>
        {children}
        {canEdit && <div className="space-y-2 border-t border-ink/15 pt-3 dark:border-white/15">
          <Button variant="secondary" onClick={()=>edit("edit")}><Pencil size={16}/>Editar programación</Button>
          <Button variant="secondary" onClick={()=>edit("duplicate")}><Copy size={16}/>Duplicar servicio</Button>
        </div>}
        {canDelete && <Button variant="danger" onClick={remove}><Trash2 size={16}/>Eliminar servicio</Button>}
      </div>
    </Modal>
    <Modal open={Boolean(fallback)} title="Compartir servicio" onClose={()=>setFallback(false)}>
      <textarea aria-label="Orden para compartir" readOnly onFocus={e=>e.target.select()} className="h-56 w-full rounded-xl p-3" value={order+"\n"+fallback}/>
    </Modal>
  </>;
}
