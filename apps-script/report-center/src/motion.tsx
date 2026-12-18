import berca from './berca-288.png?inline';
import { LoaderCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

export function Spinner() {
  return <LoaderCircle className="rc-spinner" aria-hidden="true"/>;
}

export function Progress({label}:{label:string}) {
  return <div className="rc-progress" role="progressbar" aria-label={label}/>;
}

export function Paper({label}:{label:string}) {
  return <div className="rc-paper" role="status" aria-label={label}>
    <div aria-hidden="true"><Skeleton/><Skeleton/><Skeleton/><Skeleton/></div>
  </div>;
}

// Only the reveal mask moves. Every visible pixel comes from the supplied mark.
function BercaAssembly() {
  return <svg className="rc-mark" width="80" height="80" viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <mask id="berca-reveal" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
        <circle className="rc-ring" cx="50" cy="50" r="48.5" fill="none" stroke="white"
          strokeWidth="4" pathLength="1" strokeDasharray="1" transform="rotate(-90 50 50)"/>
        <clipPath id="berca-inside"><circle cx="50" cy="50" r="47.5"/></clipPath>
        <g clipPath="url(#berca-inside)" fill="white">
          <rect className="rc-cap" width="100" height="41"/>
          <rect className="rc-cap rc-base" y="59" width="100" height="41"/>
          <rect className="rc-letters" y="40" width="100" height="20"/>
        </g>
      </mask>
    </defs>
    <image href={berca} width="100" height="100" mask="url(#berca-reveal)"/>
  </svg>;
}

export function Startup() {
  return <div className="rc-start" role="status" aria-label="Loading Berca Report Center">
    <div className="rc-queue" aria-hidden="true">
      <Skeleton className="h-7 w-36"/>
      {[0,1,2].map(i=><Skeleton key={i} className="h-5 w-28"/>)}
      <Skeleton className="mt-4 h-9"/>
      {Array.from({length:7},(_,i)=><div key={i}><Skeleton className="mb-2 h-3 w-4/5"/><Skeleton className="h-3 w-1/2"/></div>)}
    </div>
    <div className="rc-shell" aria-hidden="true">
      <div><Skeleton className="h-4 w-1/3"/><Skeleton className="h-6 w-24"/></div>
      <div className="rc-brand"><BercaAssembly/><strong>Report Center</strong>
        <span className="rc-credit">Built by <b>Avecena Basuni</b></span>
        <div className="rc-wait"><Progress label="Initializing"/></div>
      </div>
    </div>
    <span className="sr-only">Loading Report Center… Built by Avecena Basuni.</span>
  </div>;
}
