import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Presentation, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Paper, Progress } from './motion';
import { rpc,type Report,type SlideManifest } from './rpc';
import { errorMessage, safeLink } from './model';

export function useSlideDocument(report:Report, enabled:boolean, invalidated:(reason:string)=>void) {
  const [manifest,setManifest]=useState<SlideManifest|null>(null);
  const [loading,setLoading]=useState(false);
  const [problem,setProblem]=useState('');
  const initial=useRef(false);
  const active=useRef(false);
  const witness=useRef<SlideManifest|null>(null);
  const sequence=useRef(0);
  const busy=useRef(false);
  const previousRead=useRef(0);
  const invalidate=useRef(invalidated);
  invalidate.current=invalidated;
  function clear(reason:string) {
    if (!witness.current) return;
    witness.current=null;setManifest(null);

    invalidate.current(reason);
  }
  async function refresh(quiet=false) {
    if(!active.current || busy.current) return;
    const request=++sequence.current;
    busy.current=true;
    if(!quiet) setLoading(true);
    try {
      const started=performance.now();
      const current=await rpc('getReportCenterSlideManifest',report.scope,report.month,report.deckId,false);
      if(!active.current || request!==sequence.current)return;
      if(current.revision!==report.revision) {
        clear('The report revision changed. Reload the report queue.');
        setProblem('The report revision changed. Reload the report queue.');
        return;
      }
      if(witness.current && witness.current.key!==current.key)clear('Slides changed. Review the updated presentation before preparing the final PDF.');
      if(!quiet)performance.measure('slides.manifest',{start:started});
      witness.current=current;setManifest(current);setProblem('');
    } catch(error) {
      if(!active.current || request!==sequence.current)return;
      const message=errorMessage(error);
      // A transport failure is not evidence that the source revision changed.
      if(!witness.current || !/server response could not be confirmed|network|timed? ?out|connection|temporarily unavailable|failed to fetch|transport|service unavailable/i.test(message)) clear(message);
      setProblem(message);
    } finally {
      if(active.current && request===sequence.current) {
        previousRead.current=Date.now();setLoading(false);busy.current=false;
      }
    }
  }
  useEffect(()=>{
    if(!enabled)return;
    active.current=true;
    if(!initial.current || !witness.current){initial.current=true;setManifest(null);void refresh();}
    const check=()=>{
      if(!document.hidden && Date.now()-previousRead.current>5000)void refresh(true);
    };
    const interval=window.setInterval(check,45000);
    window.addEventListener('focus',check);
    document.addEventListener('visibilitychange',check);
    return ()=>{
      active.current=false;sequence.current++;busy.current=false;
      window.clearInterval(interval);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);
      witness.current=null;
    };
  // The containing review is keyed by customer, period, deck and report revision.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[enabled,report.scope,report.month,report.deckId,report.revision]);

  return {manifest,loading,problem,refresh};
}

function NativeFrame({deckId,retry}:{deckId:string;retry:()=>void}) {
  const [state,setState]=useState<'waiting'|'slow'|'loaded'>('waiting');
  useEffect(()=>{
    if(state!=='waiting')return;
    const timer=window.setTimeout(()=>setState('slow'),30000);
    return ()=>window.clearTimeout(timer);
  },[state]);
  return <>
    <iframe title="Native Google Slides presentation" onLoad={()=>setState('loaded')}
      src={'https://docs.google.com/presentation/d/'+encodeURIComponent(deckId)+'/preview'}
      referrerPolicy="no-referrer" allowFullScreen/>
    {state==='waiting' && <Paper label="Loading presentation"/>}
    {state==='slow' && <div className="rc-slow" role="status">Slides is taking longer than expected.
      <Button variant="outline" onClick={retry}>Retry preview</Button></div>}
  </>;
}

export function SlidesViewer({report,document,disabled,action}:{action:React.ReactNode;report:Report;document:ReturnType<typeof useSlideDocument>;disabled:boolean}) {
  const [reload,setReload]=useState(0);
  const {manifest,loading,problem,refresh}=document;
  const slides=safeLink(report.slides,'slides');
  return <section className="slide-workspace" aria-label="Google Slides preview" aria-busy={loading}>
    {manifest && loading && <Progress label="Refreshing slides"/>}
    <div className="slide-top">
      <span className="slide-summary"><Presentation aria-hidden="true"/>{manifest ? manifest.count+(manifest.count===1?' slide':' slides') : 'Google Slides'}</span>
      <div className="actions">
        <Button variant="ghost" size="icon" aria-label="Refresh Slides" title="Refresh Slides" disabled={loading||disabled}
          onClick={()=>{void refresh();setReload(n=>n+1);}}><RefreshCw/></Button>
        {slides && <Button asChild variant="outline"><a href={slides} title="Edit in Google Slides" target="_blank" rel="noopener noreferrer"><span className="max-lg:sr-only">Edit in Google Slides</span><ExternalLink/></a></Button>}
        {action}
      </div>
    </div>
    {manifest ? <div className="slide-stage native-stage" tabIndex={-1}>
      <NativeFrame key={manifest.key+':'+reload} deckId={report.deckId} retry={()=>setReload(n=>n+1)}/>
    </div> : <div className="slide-stage" tabIndex={-1}>
      {problem ? <div className="slide-image-message" role="alert"><p>{problem}</p>
        <Button variant="outline" onClick={()=>void refresh()}>Retry preview</Button></div>
        : <Paper label="Loading presentation"/>}
    </div>}
  </section>;
}
