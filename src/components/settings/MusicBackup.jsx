import {useState} from "react";
import {collection,getDocsFromServer} from "firebase/firestore";
import {db} from "../../lib/firebase";
import {useMusicData} from "../../hooks/useMusicData";
import {appVersion} from "../../data/changelog";
import {musicBackup} from "../../services/musicBackup";
import {todayString} from "../../services/dateUtils";
import {Button} from "../ui/Button";

export function MusicBackup(){
  const data=useMusicData();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function download(){
    if(busy || !confirm("La copia contiene correos y datos internos. Guárdala en una carpeta privada de la iglesia. ¿Descargar ahora?")) return;
    setBusy(true);
    setMessage("");
    try {
      const backup=await musicBackup(async path=>{
        if(data.useLocal){
          if(path==="settings")return [{id:"main",data:data.settings}];
          return (data[path] || []).map(row=>({id:row.id||row.email,data:row}));
        }
        const result=await getDocsFromServer(collection(db,path));
        return result.docs.map(doc=>({id:doc.id,data:doc.data()}));
      },appVersion);
      const link=document.createElement("a");
      link.href=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:"application/json"}));
      link.download=(data.useLocal?"demo-":"")+"musica-"+todayString()+".json";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      setMessage("Copia preparada · "+backup.collections.songs.length+" cantos y "+backup.collections.schedules.length+" servicios. Comprueba tu carpeta de descargas.");
    }catch{
      setMessage("No se generó la copia. Comprueba la conexión y los permisos de administrador.");
    }finally{setBusy(false);}
  }
  return <details className="rounded-xl bg-ink/5 p-4 dark:bg-white/10">
    <summary className="cursor-pointer font-bold">Respaldo de datos</summary>
    <p className="my-3 text-sm leading-6">Incluye repertorio, servicios, guías, temas, ajustes, permisos, versículos, avisos y auditoría en JSON. Guarda aparte los PDF, audios y diapositivas. No incluye credenciales, actividad de lectura ni listas locales. Para recuperar los datos pide apoyo técnico.</p>
    <Button isLoading={busy} onClick={download}>{busy?"Preparando copia…":data.useLocal?"Descargar ejemplo":"Descargar respaldo"}</Button>
    <p className="mt-2 text-sm" role="status">{message}</p>
  </details>;
}
