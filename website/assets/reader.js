import * as pdfjs from "./pdfjs/pdf.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = new URL("./pdfjs/pdf.worker.mjs", import.meta.url).href;
const $ = id => document.getElementById(id);
const file = window.ARCHIVE_CATALOG.files.find(f => f.id === new URLSearchParams(location.search).get("id"));
const scroller = $("pages"), stack = $("page-stack"), status = $("status");
let pdf, observer, zoom = 1, currentPage = 1, generation = 0, busy = false;
const sheets = [], nearby = new Set(), queue = [], rendering = new Map();
function showError(message) { status.hidden = false; status.textContent = message; }
function startPage() { const n = Number(new URLSearchParams(location.hash.slice(1)).get("page")); return Number.isInteger(n) && n > 0 ? n : 1; }
function fitSize() { return Math.max(240, Math.min(1080, scroller.clientWidth - 30)) * zoom; }
function layout() {
  const width = fitSize();
  sheets.forEach((sheet, index) => { const [w,h] = file.page_sizes?.[index] || [612,792]; sheet.style.width = `${width}px`; sheet.style.height = `${width * h / w}px`; });
}
function clearPage(index) {
  const task = rendering.get(index); if (task) task.cancel();
  const canvas = sheets[index].querySelector("canvas"); if (canvas) { canvas.width = 0; canvas.height = 0; canvas.remove(); }
  delete sheets[index].dataset.rendered;
}
function enqueue(index) {
  if (!nearby.has(index) || sheets[index].dataset.rendered || rendering.has(index) || queue.includes(index)) return;
  queue.push(index); void drain();
}
async function drain() {
  if (busy || !pdf) return;
  busy = true;
  while (queue.length) {
    const index = queue.shift();
    if (!nearby.has(index) || sheets[index].dataset.rendered) continue;
    const version = generation;
    let page, canvas;
    try {
      page = await pdf.getPage(index + 1);
      if (version !== generation || !nearby.has(index)) continue;
      const base = page.getViewport({scale:1}), width = fitSize();
      const viewport = page.getViewport({scale:width/base.width});
      const ratio = window.devicePixelRatio || 1;
      canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width * ratio); canvas.height = Math.ceil(viewport.height * ratio);
      canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", `Document page ${index+1}`);
      sheets[index].style.height = `${viewport.height}px`;
      const task = page.render({canvasContext:canvas.getContext("2d"),viewport,transform:ratio === 1 ? null : [ratio,0,0,ratio,0,0]});
      rendering.set(index, task); await task.promise;
      if (version !== generation || !nearby.has(index)) { canvas.width=0;canvas.height=0;continue; }
      sheets[index].replaceChildren(canvas); sheets[index].dataset.rendered = "true";
    } catch(error) {
      if (error?.name !== "RenderingCancelledException") showError("A page preview could not render. The complete PDF remains available from Download PDF.");
    } finally {
      rendering.delete(index);
      if (page) page.cleanup();
      // A zoom can cancel a render while the sheet stays inside the viewport.
      // IntersectionObserver will not necessarily fire again for that sheet.
      if (version !== generation && nearby.has(index)) enqueue(index);
    }
  }
  busy = false;
}
function go(number, updateHash=true) {
  if (!pdf) return;
  const n = Math.max(1,Math.min(pdf.numPages,Number(number)||1)); currentPage=n;
  sheets[n-1].scrollIntoView({block:"start",behavior:"instant"});
  $("page-input").value=n;
  if(updateHash) history.replaceState(null,"",`#page=${n}`);
}
function changeZoom(next) {
  const anchor = currentPage; zoom = Math.max(.5,Math.min(4,next)); generation++;
  queue.length=0; sheets.forEach((_,i)=>clearPage(i)); layout();
  $("fit-width").textContent = zoom===1 ? "Fit width" : `${Math.round(zoom*100)}%`;
  go(anchor,false); nearby.forEach(enqueue);
}
async function init() {
  if (!file) { $("document-title").textContent="Document not found";showError("Choose a document from the library.");return; }
  $("document-title").textContent=file.id;document.title=`${file.id} | Epstein Library`;
  $("download").href=file.path;$("download").download=file.filename;$("original").href=file.source_url;
  for (const r of file.restorations || []) { const option=document.createElement("option");option.value=r.page;option.textContent=`p${r.page} · ${r.value}`;$("restored-select").append(option); }
  $("sources").hidden=!file.notes_page;
  try {
    pdf = await pdfjs.getDocument({url:file.path,standardFontDataUrl:new URL("./pdfjs/standard_fonts/",import.meta.url).href,wasmUrl:new URL("./pdfjs/wasm/",import.meta.url).href,disableAutoFetch:true,disableStream:true}).promise;
    $("page-total").textContent=`/ ${pdf.numPages}`;$("page-input").max=pdf.numPages;
    for(let i=0;i<pdf.numPages;i++){const sheet=document.createElement("section");sheet.className="pdf-sheet";sheet.dataset.index=i;sheet.dataset.label=`Page ${i+1}`;sheet.setAttribute("aria-label",`Page ${i+1}`);sheet.tabIndex=-1;stack.append(sheet);sheets.push(sheet);}
    layout();status.hidden=true;
    observer=new IntersectionObserver(entries=>{for(const entry of entries){const i=Number(entry.target.dataset.index);if(entry.isIntersecting){nearby.add(i);enqueue(i);}else{nearby.delete(i);clearPage(i);}}},{root:scroller,rootMargin:"900px 0px"});
    sheets.forEach(s=>observer.observe(s));go(startPage(),false);
    let frame=false;scroller.addEventListener("scroll",()=>{if(frame)return;frame=true;requestAnimationFrame(()=>{
      frame=false;
      // Observer notifications can lag a direct jump. Locate the visible page
      // from layout, rather than the previous viewport's render queue.
      const top=scroller.getBoundingClientRect().top+16;
      let low=0,high=sheets.length-1;
      while(low<high){const mid=Math.floor((low+high)/2);if(sheets[mid].getBoundingClientRect().bottom<=top)low=mid+1;else high=mid;}
      currentPage=low+1;
      if(document.activeElement!==$("page-input"))$("page-input").value=currentPage;
    });});
    $("page-form").addEventListener("submit",e=>{e.preventDefault();go($("page-input").value);});
    $("restored-select").addEventListener("change",()=>{if($("restored-select").value)go($("restored-select").value);});
    $("sources").addEventListener("click",()=>go(file.notes_page));
    $("zoom-in").addEventListener("click",()=>changeZoom(zoom+.25));$("zoom-out").addEventListener("click",()=>changeZoom(zoom-.25));$("fit-width").addEventListener("click",()=>changeZoom(1));
    window.addEventListener("hashchange",()=>go(startPage(),false));
    let timer;window.addEventListener("resize",()=>{clearTimeout(timer);timer=setTimeout(()=>changeZoom(zoom),180);});
  } catch(error) { showError("The preview could not load. Use Download PDF to open the complete document."); console.error(error); }
}
void init();
