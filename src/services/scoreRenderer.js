// Shared by the offline availability check and the rehearsal viewer.
let runtime;
export function loadScoreRenderer() {
  if (!runtime) {
    runtime=Promise.all([import("pdfjs-dist"),import("pdfjs-dist/build/pdf.worker.min.mjs?url")])
      .then(([pdf,worker])=>{
        pdf.GlobalWorkerOptions.workerSrc=worker.default;
        return {pdf,workerUrl:worker.default};
      }).catch(error=>{runtime=undefined;throw error;});
  }
  return runtime;
}

export async function hasOfflineScoreWorker() {
  try {
    const {workerUrl}=await loadScoreRenderer();
    return Boolean(await caches.match(new URL(workerUrl,location.href).href));
  } catch {return false;}
}

export async function openScoreDocument(blob) {
  const {pdf}=await loadScoreRenderer();
  return pdf.getDocument({data:await blob.arrayBuffer(),isEvalSupported:false});
}

// Use the actual viewer on every page at a small resolution; checking the PDF
// header and trailer alone cannot tell us whether the browser can render it.
export async function verifyScoreReadable(blob) {
  let task,canvas;
  try {
    task=await openScoreDocument(blob);
    const doc=await task.promise;
    if (!doc.numPages) return false;
    for (let i=1;i<=doc.numPages;i++) {
      const page=await doc.getPage(i);
      const size=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(1,180/Math.max(size.width,size.height))});
      canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.ceil(viewport.width));
      canvas.height=Math.max(1,Math.ceil(viewport.height));
      await page.render({canvas,viewport}).promise;
      canvas.width=canvas.height=0;
      page.cleanup();
    }
    return true;
  } catch {return false;}
  finally {
    if (canvas) canvas.width=canvas.height=0;
    if (task) await task.destroy().catch(()=>{});
  }
}
