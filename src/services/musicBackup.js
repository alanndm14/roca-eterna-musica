// Portable data export, not a replacement for a managed database snapshot.
const sensitive = /token|password|secret|privatekey|credential|authorization|apikey|subscription/i;
const accessFields = new Set(["email","displayName","preferredDisplayName","active","role","viewerType","uid","createdAt","updatedAt"]);

export function backupRecord(name, id, data) {
  const access = ["users","authorizedEmails","allowedEmails"].includes(name);
  const safe = access ? Object.fromEntries(Object.entries(data).filter(([key])=>accessFields.has(key))) : data;
  return {id, data: JSON.parse(JSON.stringify(safe,(key,value)=>{
    if (sensitive.test(key.replace(/[-_]/g,""))) return undefined;
    return value;
  }))};
}

export async function musicBackup(read, version) {
  const collections={};
  for (const name of ["songs","schedules","plannedNewSongs","themes","settings","users","authorizedEmails","allowedEmails","loginVerses","dailyVerseOverrides","auditLogs","notifications"]) {
    const docs=await read(name);
    collections[name]=docs.map(({id,data})=>backupRecord(name,id,data));
  }
  const ids=collections.songs.map(song=>song.id);
  for(let i=0;i<ids.length;i+=6) {
    await Promise.all(ids.slice(i,i+6).map(async id=>{
      const path="songs/"+id+"/practiceGuides";
      const docs=await read(path);
      if(docs.length) collections[path]=docs.map(doc=>backupRecord(path,doc.id,doc.data));
    }));
  }
  return {format:"roca-musica-v1",version,createdAt:new Date().toISOString(),
    excluded:["Firebase Auth","archivos externos","tokens","lecturas individuales","preferencias locales"],
    collections};
}
