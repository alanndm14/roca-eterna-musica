import { useEffect, useRef, useState } from "react";
import { cachedScore, downloadCachedScore, scoreBlob } from "../../services/rehearsalCache";
import { openScoreDocument } from "../../services/scoreRenderer";
import { Button } from "../ui/Button";

export function ScorePages({url,fallback,title}) {
  const host=useRef(null);
  const [status,setStatus]=useState("loading");
  const [saved,setSaved]=useState(false);
  const [downloadError,setDownloadError]=useState("");
  const download=async()=>{
    try {await downloadCachedScore(url,title);setDownloadError("");}
    catch {setDownloadError("No se pudo descargar la copia local. Vuelve a abrir el servicio con internet.");}
  };
  useEffect(()=>{
    let cancelled=false,task,render;
    const node=host.current;
    node.replaceChildren();
    setStatus("loading");setSaved(false);setDownloadError("");
    (async()=>{
      try {
        const savedResponse=await cachedScore(url);
        if (!cancelled) setSaved(Boolean(savedResponse));
        const blob=await scoreBlob(url);
        const cached=await cachedScore(url);
        if (cancelled) return;
        setSaved(Boolean(cached));
        task=await openScoreDocument(blob);
        if (cancelled) {await task.destroy().catch(()=>{});return;}
        const doc=await task.promise;
        for(let i=1;i<=doc.numPages;i++){
          const page=await doc.getPage(i);
          if (cancelled) return;
          const size=page.getViewport({scale:1});
          const width=Math.min(2000,Math.max(1250,node.clientWidth*devicePixelRatio));
          const viewport=page.getViewport({scale:Math.min(width/size.width,Math.sqrt(5000000/(size.width*size.height)))});
          const canvas=document.createElement("canvas");
          canvas.width=Math.ceil(viewport.width);
          canvas.height=Math.ceil(viewport.height);
          canvas.setAttribute("aria-label",title+" · página "+i);
          render=page.render({canvas,viewport});
          await render.promise;
          if (cancelled) return;
          node.append(canvas);
          setStatus("ready");
          page.cleanup();
        }
      } catch {
        if (!cancelled) {node.replaceChildren();setStatus("failed");}
      }
    })();
    return ()=>{cancelled=true; render?.cancel(); task?.destroy().catch(()=>{}); node.replaceChildren();};
  },[url,title]);
  return <>
    <div className="score-pages" ref={host}/>
    {status==="ready" && saved && <div className="p-2 text-center"><Button variant="secondary" onClick={download}>Descargar PDF guardado</Button>{downloadError && <p role="alert">{downloadError}</p>}</div>}
    {status==="loading" && <p role="status" className="p-6 text-center text-sm">Abriendo partitura…</p>}
    {status==="failed" && (saved ?
      <div className="space-y-3 p-5" role="status">
        <p>El visor no pudo abrir esta partitura. El archivo está guardado en este dispositivo.</p>
        <Button variant="secondary" onClick={download}>Descargar PDF guardado</Button>
        {downloadError && <p role="alert">{downloadError}</p>}
        {navigator.onLine && fallback && <a className="block text-sm underline" href={fallback} target="_blank" rel="noreferrer">Abrir alternativa en línea</a>}
      </div> : navigator.onLine && fallback ?
      <iframe title={"Acordes de "+title} src={fallback} className="h-full w-full"/> :
      <p className="p-5">Esta partitura no está disponible. Vuelve a abrir el servicio con internet.</p>)}
  </>;
}

const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
export function useReadingGestures(reading,open,index,step,toggle) {
  const actions=useRef();
  actions.current={step,toggle};
  useEffect(()=>{
    const el=reading.current;
    if (!open || !el) return;
    let start,zoom=1,pinch,ignore=false;
    const resize=(value,x,y)=>{
      const old=zoom;
      zoom=Math.min(3,Math.max(1,value));
      el.style.setProperty("--sheet-width",zoom*100+"%");
      el.classList.toggle("magnified",zoom>1);
      const rect=el.getBoundingClientRect();
      el.scrollLeft=(el.scrollLeft+x-rect.left)*zoom/old-(x-rect.left);
      el.scrollTop=(el.scrollTop+y-rect.top)*zoom/old-(y-rect.top);
    };
    const begin=e=>{
      const t=e.touches;
      if(t.length===1){
        start={x:t[0].clientX,y:t[0].clientY,time:Date.now(),scroll:el.scrollTop};
        ignore=false;
      } else {
        ignore=true;
        pinch={distance:distance(t)||1,zoom};
      }
    };
    const move=e=>{
      const t=e.touches;
      if(t.length!==2 || !pinch) return;
      if(e.cancelable)e.preventDefault();
      resize(pinch.zoom*distance(t)/pinch.distance,(t[0].clientX+t[1].clientX)/2,(t[0].clientY+t[1].clientY)/2);
    };
    const end=e=>{
      if (ignore || !start || e.touches.length) return;
      const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;
      if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.6 && zoom===1 &&
          Math.abs(el.scrollTop-start.scroll)<14 && Date.now()-start.time<950) actions.current.step(dx<0?1:-1);
      start=null;
    };
    const cancel=()=>{start=null;pinch=null;ignore=true;};
    const click=e=>{
      if (!ignore && !e.target.closest("a,button") && !window.getSelection()?.toString()) actions.current.toggle();
    };
    const events={touchstart:begin,touchmove:move,touchend:end,touchcancel:cancel,click};
    for (const [type,fn] of Object.entries(events)) el.addEventListener(type,fn,{passive:type!=="touchmove"});
    return ()=>{
      for(const [type,fn] of Object.entries(events)) el.removeEventListener(type,fn);
      el.style.removeProperty("--sheet-width");
      el.classList.remove("magnified");
      el.scrollLeft=0;
    };
  },[open,index,reading]);
}
