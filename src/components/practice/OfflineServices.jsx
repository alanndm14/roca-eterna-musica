import { useEffect, useState } from "react";
import { CloudOff, CloudDownload, CheckCircle2 } from "lucide-react";
import { cachedScore, readShelf, saveSnapshot, scoreBlob, scoreUrl, snapshotService } from "../../services/rehearsalCache";
import { Rehearsal } from "./Rehearsal";
import { hasOfflineScoreWorker, verifyScoreReadable } from "../../services/scoreRenderer";
import { Button } from "../ui/Button";

export function Availability({uid,schedule,songs,showKey,label,storageKey}) {
  const [status,setStatus]=useState("");
  useEffect(()=>{
    if (!uid || !songs.length) return;
    let stopped=false, run=0;
    const prepare=async()=>{
      const id=++run;
      const snapshot=snapshotService(schedule,songs,showKey,label,storageKey);
      const saved=saveSnapshot(uid,snapshot);
      setStatus(navigator.onLine ? "Preparando partituras…" : "Revisando partituras…");
      const results=await Promise.all(songs.map(async song=>{
        const url=scoreUrl(song);
        if (!url) return false;
        try { await scoreBlob(url,true); return Boolean(await cachedScore(url)); }
        catch { return false; }
      }));
      if (stopped || run!==id) return;
      const count=results.filter(Boolean).length;
      if (!saved || !navigator.serviceWorker?.controller) {
        setStatus("Acceso sin conexión no confirmado");return;
      }
      if (count!==songs.length) {
        setStatus("Orden y "+count+" de "+songs.length+" PDF sin conexión");return;
      }
      setStatus("Comprobando el visor de PDF…");
      const workerReady=await hasOfflineScoreWorker();
      let readable=workerReady;
      if (workerReady) {
        // Verify the stored bytes rather than a new online download. Serial
        // rendering keeps mobile memory use low.
        for (const song of songs) {
          if (stopped || run!==id) return;
          try {
            const response=await cachedScore(scoreUrl(song));
            if (!response || !await verifyScoreReadable(await response.blob())) {readable=false;break;}
          } catch {readable=false;break;}
        }
      }
      if (stopped || run!==id) return;
      setStatus(readable ? "Disponible sin conexión" : "PDF guardados · visor sin conexión no confirmado");
    };
    const visible=()=>{if (document.visibilityState==="visible") prepare();};
    prepare();
    window.addEventListener("online",prepare);
    window.addEventListener("offline",prepare);
    navigator.serviceWorker?.addEventListener("controllerchange",prepare);
    document.addEventListener("visibilitychange",visible);
    return ()=>{
      stopped=true;
      window.removeEventListener("online",prepare);
      window.removeEventListener("offline",prepare);
      document.removeEventListener("visibilitychange",visible);
      navigator.serviceWorker?.removeEventListener("controllerchange",prepare);
    };
  },[uid,schedule,songs,showKey,label,storageKey]);
  const Icon=status==="Disponible sin conexión" ? CheckCircle2 : CloudDownload;
  return songs.length ? <span role="status" className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-white"><Icon size={15}/>{status}</span> : null;
}

function OfflinePdf({service}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const download=async()=>{
    setBusy(true);
    try {
      const buffers=[];
      for (const song of service.songs) {
        const response=song.pdfUrl && await cachedScore(song.pdfUrl);
        if (!response) {setError("Falta la partitura de "+song.title+". Abre el servicio con internet.");return;}
        buffers.push(await response.arrayBuffer());
      }
      const {flattenPdfBuffers,downloadBlob}=await import("../../services/mergeServicePdfs");
      const bytes=await flattenPdfBuffers(buffers);
      downloadBlob(new Blob([bytes],{type:"application/pdf"}),service.label+" "+service.date+".pdf");
      setError("");
    } catch { setError("No se pudo unir el PDF. Puedes abrir las partituras en Ensayar."); }
    finally {setBusy(false);}
  };
  return <><Button className="ml-2" variant="darkSubtle" onClick={download} isLoading={busy}>PDF unido</Button>
    {error && <p role="alert">{error}</p>}</>;
}

export function OfflineServices({uid}) {
  const [online,setOnline]=useState(navigator.onLine);
  const items=readShelf(uid);
  const [id,setId]=useState(()=>new URLSearchParams(location.hash.split("?")[1]).get("schedule"));
  const current=items.find(s=>s.id===id) || items[0];
  useEffect(()=>{
    const refresh=()=>{
      setOnline(navigator.onLine);
      if (navigator.onLine && !document.querySelector("[data-reading]")) location.reload();
    };
    window.addEventListener("online",refresh);
    window.addEventListener("offline",refresh);
    return ()=>{window.removeEventListener("online",refresh);window.removeEventListener("offline",refresh);};
  },[]);
  return <main className="mx-auto max-w-2xl space-y-4 p-4 text-ink dark:!text-white">
    <header className="rounded-3xl bg-gradient-to-br from-[#123638] to-[#245653] p-5 text-white">
      <p className="flex items-center gap-2 text-sm"><CloudOff size={16}/>Roca Eterna · Copia local</p>
      <h1 className="my-3 text-2xl font-bold">Servicios guardados</h1>
      {current ? <>
        <select aria-label="Servicio guardado" className="mb-3 block w-full rounded-xl bg-white p-3 text-black" value={current.id} onChange={e=>setId(e.target.value)}>
          {items.map(s=><option key={s.id} value={s.id}>{s.label} · {s.date} {s.time}</option>)}
        </select>
        <Rehearsal key={current.id} songs={current.songs} showKey={current.showKey} storageKey={current.storageKey}/>
        <OfflinePdf key={"pdf"+current.id} service={current}/>
      </> : <p>Abre un servicio con internet para guardarlo en este dispositivo.</p>}
    </header>
    {online && <Button onClick={()=>location.reload()}>Actualizar servicios</Button>}
    {current?.notes && <p className="whitespace-pre-wrap">{current.notes}</p>}
    {current?.songs.map((s,i)=><article className="rounded-2xl border border-ink/15 p-4 dark:border-white/20" key={i}>
      <h2 className="font-semibold">{i+1}. {s.title}</h2>
      {current.showKey && <p>{s.mainKey} {s.capo>0 && "· Capo "+s.capo+" → "+s.keyWithCapo}</p>}
      {s.notes && <p className="mt-1 whitespace-pre-wrap text-sm">{s.notes}</p>}
    </article>)}
  </main>;
}
