import { Paper } from './motion';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Minus, Plus, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { rpc, type Preview } from './rpc';
import { errorMessage, staleError } from './model';

type Viewport = { width:number; height:number };
type RenderTask = { promise:Promise<void>; cancel():void };
type PdfPage = { getViewport(options:{scale:number}):Viewport; render(options:{canvas:HTMLCanvasElement;viewport:Viewport;
  transform:number[];annotationMode:number}):RenderTask; cleanup():void };
type PdfDocument = { numPages:number; getPage(page:number):Promise<PdfPage> };
type LoadingTask = { promise:Promise<PdfDocument>; destroy():Promise<void> };
type PdfLibrary = { version:string; AnnotationMode:{ DISABLE:number }; PDFWorker:new (props:{port:Worker})=>unknown;
  getDocument(options:{data:Uint8Array;worker:unknown;useWasm:boolean;useWorkerFetch:boolean;enableXfa:boolean;
    disableWorkerRendering:boolean;useSystemFonts:boolean;canvasMaxAreaInBytes:number}):LoadingTask };
type Session = { library:PdfLibrary; document:PdfDocument };
type ViewerProps = { preview:Preview; onOpened:(token:string,via?:'drive'|'viewer')=>void; onStale:(token:string,message:string)=>void };

function decode(value:string) {
  const native = Uint8Array as typeof Uint8Array & { fromBase64?:(input:string)=>Uint8Array<ArrayBuffer> };
  if (native.fromBase64) return native.fromBase64(value);
  const binary=atob(value);
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
  return bytes;
}
async function moduleUrl(data:string) {
  const stream=new Blob([decode(data)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()],{type:'text/javascript'}));
}
let packedRuntime:Promise<{ library:PdfLibrary;worker:string }>|undefined;
function runtime() {
  packedRuntime ||= rpc('loadReportCenterPdfRuntime').then(async assets=>{
    const url=await moduleUrl(assets.main);
    try {
      const library=await import(/* @vite-ignore */ url) as PdfLibrary;
      if (assets.version!==library.version) throw new Error('PDF viewer runtime version mismatch.');
      return { library,worker:assets.worker };
    } finally { URL.revokeObjectURL(url); }
  }).catch(error=>{packedRuntime=undefined;throw error;});
  return packedRuntime;
}
export function PdfViewer(props:ViewerProps) {
  const {token,sha256,inlineAvailable}=props.preview;
  return <PdfSession key={JSON.stringify([token,sha256,inlineAvailable])} {...props}/>;
}
function PdfSession({preview,onOpened,onStale}:ViewerProps) {
  const [full,setFull]=useState(false);
  const [page,setPage]=useState(1);
  const [zoom,setZoom]=useState(1);
  const [session,setSession]=useState<Session|null>(null);
  const [status,setStatus]=useState('');
  const [error,setError]=useState(false);
  const [{width,height},setSize]=useState({width:0,height:0});
  const canvas=useRef<HTMLCanvasElement|null>(null);
  const [sheet,setSheet]=useState<HTMLDivElement|null>(null);
  const fullButton=useRef<HTMLButtonElement|null>(null);
  const render=useRef<RenderTask|null>(null);
  const callbacks=useRef({onOpened,onStale});
  callbacks.current={onOpened,onStale};
  const {token,sha256}=preview;

  useEffect(()=>{
    const view=sheet;
    if (!view) return;
    const measure=()=>setSize({width:view.clientWidth,height:view.clientHeight});
    const observer=new ResizeObserver(measure);
    observer.observe(view);
    measure();
    return ()=>observer.disconnect();
  },[sheet]);

  useEffect(()=>{
    if (!sha256 || !preview.inlineAvailable) return;
    let active=true;
    let worker:Worker|undefined;
    let workerUrl='';
    let task:LoadingTask|undefined;
    setSession(null);setError(false);setStatus('Loading PDF…');

    function stop() {
      render.current?.cancel();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
      if (task) {
        const deadline=setTimeout(()=>worker?.terminate(),1000);
        void task.destroy().catch(()=>{}).finally(()=>{clearTimeout(deadline);worker?.terminate();});
      } else worker?.terminate();
    }
    function unavailable() {
      if (!active) return;
      active=false;
      stop();setSession(null);setError(true);setStatus('Preview unavailable. Open the PDF in Drive.');
    }
    const timeout=setTimeout(unavailable,30000);
    async function load() {
      try {
        if (!crypto.subtle || !window.DecompressionStream) throw new Error('PDF preview is unavailable in this browser.');
        const [payload,assets]=await Promise.all([rpc('readReportCenterPreview',token),runtime()]);
        if (!active) return;
        const bytes=decode(payload);
        const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        const hash=btoa(String.fromCharCode(...digest)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
        if (!active) return;
        if (hash!==sha256?.replace(/=+$/,'')) throw new Error('The preview PDF changed. Export again.');
        workerUrl=await moduleUrl(assets.worker);
        if (!active) {URL.revokeObjectURL(workerUrl);return;}
        worker=new Worker(workerUrl,{type:'module'});
        worker.addEventListener('error',unavailable,{once:true});
        task=assets.library.getDocument({data:bytes,worker:new assets.library.PDFWorker({port:worker}),useWasm:false,
          useWorkerFetch:false,enableXfa:false,disableWorkerRendering:true,useSystemFonts:true,canvasMaxAreaInBytes:12_000_000});
        const document=await task.promise;
        if (active) setSession({library:assets.library,document});
      } catch (issue) {
        if (!active) return;
        if (staleError.test(errorMessage(issue))) {
          setFull(false);
          callbacks.current.onStale(token,'Preview is stale or unavailable. Re-export the current PDF.');
        } else unavailable();
      } finally {
        clearTimeout(timeout);
        if (workerUrl) URL.revokeObjectURL(workerUrl);
      }
    }
    void load();
    return ()=>{
      const needsCleanup=active;
      active=false;clearTimeout(timeout);
      if(needsCleanup)stop();
      const output=canvas.current;
      if(output)output.width=output.height=0;
    };
  },[token,sha256,preview.inlineAvailable]);

  useEffect(()=>{
    const output=canvas.current;
    if(!session || !output || width<30 || height<30) return;
    let active=true;
    let task:RenderTask|undefined;
    let pdfPage:PdfPage|undefined;
    const previous=render.current;
    setStatus(output.width ? '' : 'Rendering page…');setError(false);
    const buffer=document.createElement('canvas');
    async function draw() {
      try {
        await previous?.promise.catch(()=>{});
        if(!active || !session || !output) return;
        pdfPage=await session.document.getPage(page);
        if(!active) return;
        const unit=pdfPage.getViewport({scale:1});
        const viewport=pdfPage.getViewport({scale:Math.min(1.7,(width-24)/unit.width,(height-24)/unit.height)*zoom});
        const density=Math.min(window.devicePixelRatio || 1,2,4096/Math.max(viewport.width,viewport.height),
          Math.sqrt(3_000_000/(viewport.width*viewport.height)));
        // Scale the last complete frame while PDF.js paints the next one offscreen.
        buffer.width=Math.max(1,Math.floor(viewport.width*density));
        buffer.height=Math.max(1,Math.floor(viewport.height*density));
        output.style.width=Math.floor(viewport.width)+'px';
        output.style.height=Math.floor(viewport.height)+'px';
        task=pdfPage.render({canvas:buffer,viewport,transform:[density,0,0,density,0,0],
          annotationMode:session.library.AnnotationMode.DISABLE});
        render.current=task;
        await task.promise;
        if(!active || output!==canvas.current) return;
        const context=output.getContext('2d');
        if(!context) throw new Error('Canvas unavailable.');
        output.width=buffer.width;
        output.height=buffer.height;
        context.drawImage(buffer,0,0);
        output.style.visibility='visible';
        setStatus('');callbacks.current.onOpened(token);
      } catch {
        if(active){setError(true);setStatus('This page could not be rendered. Open the PDF in Drive.');}
      } finally {buffer.width=buffer.height=0;pdfPage?.cleanup();}
    }
    void draw();
    return ()=>{active=false;task?.cancel();};
  },[session,width,height,page,zoom,token,sheet]);

  if(!preview.inlineAvailable || !sha256) return <div className="slide-image-message">
    <p>Open the final PDF in Drive to review the attachment.</p>
    <Button asChild><a id="pdf" href={preview.pdfUrl} target="_blank" rel="noopener noreferrer" onClick={()=>onOpened(token,'drive')}>Open in Drive <ExternalLink/></a></Button>
  </div>;
  const count=session?.document.numPages || 0;
  const pending=Boolean(status && !error);
  const controls = <>
        <div className="pdf-tools" aria-label="Preview controls">
          <div role="group" aria-label="PDF pages">
            <Button variant="ghost" size="icon" aria-label="Previous page" disabled={pending || page<=1}
              onClick={()=>{sheet?.scrollTo(0,0);setPage(page-1);}}><ChevronLeft/></Button>
            <output aria-live="polite">{count?page+' / '+count:'—'}</output>
            <Button variant="ghost" size="icon" aria-label="Next page" disabled={pending || !count || page>=count}
              onClick={()=>{sheet?.scrollTo(0,0);setPage(page+1);}}><ChevronRight/></Button>
          </div>
          <div role="group" aria-label="Zoom">
            <Button variant="ghost" size="icon" aria-label="Zoom out" disabled={!count || pending || zoom<=0.75} onClick={()=>setZoom(zoom-.25)}><Minus/></Button>
            <Button variant="ghost" aria-label="Fit page" title="Fit page" disabled={!count || pending || zoom===1} onClick={()=>setZoom(1)}>{Math.round(zoom*100)}%</Button>
            <Button variant="ghost" size="icon" aria-label="Zoom in" disabled={!count || pending || zoom>=2.5} onClick={()=>setZoom(zoom+.25)}><Plus/></Button>
          </div>
          <Button ref={fullButton} title={full?'Exit full screen':'Full screen'} variant="ghost" aria-pressed={full} onClick={()=>setFull(!full)}>{full?<Minimize2/>:<Maximize2/>}<span>{full?'Exit full screen':'Full screen'}</span></Button>
          <Button asChild variant="outline"><a id="pdf" href={preview.pdfUrl} target="_blank" rel="noopener noreferrer"
            onClick={()=>onOpened(token,'drive')}>Open in Drive <ExternalLink/></a></Button>
        </div>
        <div className="pdf-canvas" ref={setSheet} tabIndex={0} role="region" aria-label="PDF page">
          {status && (error ? <p role="alert">{status}</p> : <Paper label={status}/>)}
          {session && <canvas key={page} ref={canvas} width={0} height={0} style={{visibility:'hidden'}}
            role="img" aria-label={'PDF page '+page+' of '+count}/>}
        </div>
  </>;
  return <section className="final-viewer" aria-label="Final PDF viewer">
    {!full && controls}
    <Dialog open={full} onOpenChange={setFull}><DialogContent showCloseButton={false} className="pdf-dialog pdf-expanded"
      onOpenAutoFocus={event=>{event.preventDefault();fullButton.current?.focus();}}
      onCloseAutoFocus={event=>{event.preventDefault();fullButton.current?.focus();}}>
      <DialogTitle className="sr-only">Final PDF full screen</DialogTitle>
      <DialogDescription className="sr-only">{preview.filename}</DialogDescription>
      {full && controls}
    </DialogContent></Dialog>
  </section>;
}
