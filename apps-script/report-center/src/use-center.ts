import { useEffect, useRef, useState } from 'react';
import { rpc, type Attempt, type Email, type EmailDraft, type Mapping, type Mode, type Preview, type Routing, type Report, type Snapshot } from './rpc';
import { billingBlocks, belongsToAttempt, canConfirmSent, canSubmit, checkEmail, errorMessage, finished, gmailPending,
  keyFor, mappingFor, monthLabel, safeLink, sameMapping, staleError, unresolved } from './model';

export type Panel = 'Reports'|'Customers'|'Activity';
type Busy = 'load'|'export'|'approve'|'gmail'|'mapping'|'reconcile'|'archive';
type PreviewState = 'unexported'|'ready'|'opened'|'stale'|'error';
type Draft = Email & Pick<Preview,'recipient'|'mappedRecipient'> & { mode:Mode };
type LocalAttempt = Pick<Attempt,'attempt'|'event'|'mode'> & { prior?:Set<string> };
const compactPanel=(section:Panel)=>matchMedia(section==='Reports'?'(max-width: 767px)':'(max-width: 1050px)').matches;
type Notice = { text:string; error?:boolean };
const empty:Snapshot = {reports:[],customers:[],activity:[],mode:'DISABLED'};
const blank:Email = {subject:'',body:''};

// The ledger may contain several attempts. A later failure never clears a different reservation.
function newest(a:Attempt,b:Attempt) {
  return (Date.parse(b.time)||0)-(Date.parse(a.time)||0);
}
function reportEvent(report:Report,mode:Mode) {
  const events=report.distribution.filter(item=>item.mode===mode).reverse().sort(newest);
  const seen=new Set<string>();
  const latest=events.filter(item=>{
    if(seen.has(item.attempt))return false;
    seen.add(item.attempt);return true;
  });
  return latest.find(item=>unresolved.has(item.event)) ||
    latest.find(item=>finished.has(item.event)) || latest[0];
}

export function useCenter() {
  const [snapshot,setSnapshot] = useState(empty);
  const current = useRef(empty);
  const mounted = useRef(false);
  const readNumber = useRef(0);
  const gmailRefresh = useRef<()=>Promise<void>>(async()=>{});
  const lastGmailCheck = useRef(0);
  const checkingGmail = useRef(false);
  const reviewGeneration = useRef(0);
  const [loaded,setLoaded] = useState(false);
  const [loadError,setLoadError] = useState('');
  const [panel,setPanel] = useState<Panel>('Reports');
  const [details,setDetails] = useState<Record<Panel,boolean>>({Reports:false,Customers:false,Activity:false});
  const [reportId,setReportId] = useState('');
  const [customerId,setCustomerId] = useState('');
  const [attemptId,setAttemptId] = useState('');
  const lookup=useRef<{ key:string; attempt:LocalAttempt } | null>(null);
  const [period,setPeriod] = useState('');
  const [pendingOnly,setPendingOnly]=useState(false);
  const [search,setSearch] = useState('');
  const [customerSearch,setCustomerSearch] = useState('');
  const [query,setQuery]=useState('');
  const [outcomeFilter,setOutcomeFilter] = useState('');
  const [busy,setBusy] = useState<Busy|null>(null);
  const operation = useRef<Busy|null>(null);
  const [notice,setNotice] = useState<Notice|null>(null);
  const [view,setView]=useState<'Slides'|'FinalPDF'>('Slides');
  // Object identity binds acknowledgement to this exact immutable snapshot and email.
  const [openedVia,setOpenedVia]=useState<'drive'|'viewer'>('viewer');
  const [accepted,setAccepted]=useState<Preview|null>(null);
  const [preview,setPreview] = useState<Preview|null>(null);
  const [fileState,setFileState] = useState<PreviewState>('unexported');
  const [fileError,setFileError] = useState('');
  const [email,setEmail] = useState(blank);
  const [recipientEdits,setRecipientEdits] = useState<Record<keyof Routing,string>|null>(null);
  const [emailError,setEmailError] = useState<{field:string;text:string}|null>(null);
  const [mapping,setMapping] = useState(mappingFor());
  const [mappingFeedback,setMappingFeedback] = useState('');
  const [mappingError,setMappingError] = useState<{field?:string;text:string}|null>(null);
  // Private, session-only notes. Never transfer an outcome to another attempt.
  type Note = { outcome:string; evidence:string; error:string };
  const [notes,setNotes]=useState(new Map<string,Note>());
  function editNote(id:string, value?:Note) {
    setNotes(previous=>{
      const next=new Map(previous);
      if(value && (value.evidence || value.outcome || value.error)) next.set(id,value);
      else next.delete(id);
      return next;
    });
  }
  const [discard,setDiscard] = useState('');
  const pendingDiscard = useRef<((yes:boolean)=>void)|null>(null);
  const [local,setLocal] = useState<Record<string,LocalAttempt>>({});
  const interruptedDrafts = useRef(new Map<string,Draft>());
  const listScroll = useRef<Partial<Record<Panel,number>>>({});

  const report = snapshot.reports.find(item=>keyFor(item)===reportId);
  const customer = snapshot.customers.find(item=>item.scope===customerId);
  const matches = snapshot.reports.filter(item=>(!period || period===item.month) && item.name.toLowerCase().includes(search.trim().toLowerCase()));
  const customerTerm=customerSearch.trim().toLowerCase();
  const visibleCustomers = snapshot.customers.filter(item=>
    [item.name,item.shortName || '',item.pic,item.email].some(value=>value.toLowerCase().includes(customerTerm)));
  const copy = preview;
  const defaults=preview?.savedRouting;
  const initialRecipients={
    to:defaults?.to.join(', ') || copy?.recipient || '',
    cc:defaults?.cc.join(', ') || '',
    bcc:defaults?.bcc.join(', ') || '',
  };
  const recipients=recipientEdits || initialRecipients;
  const emailDirty = Boolean(copy && (email.subject!==copy.subject || email.body!==copy.body || email.html!==copy.html ||
    recipients.to!==initialRecipients.to || recipients.cc!==initialRecipients.cc || recipients.bcc!==initialRecipients.bcc));
  const mappingDirty = Boolean(customer && !sameMapping(mapping,mappingFor(customer)));
  const nativeGmail=snapshot.mode==='PRODUCTION';
  const acknowledged=Boolean(preview && accepted===preview && fileState==='opened');
  function acknowledge(value:boolean) {
    setAccepted(value && !operation.current && fileState==='opened'?preview:null);
  }
  const groups = new Map<string,Attempt[]>();
  for (const item of [...snapshot.activity].sort(newest)) {
    const group=groups.get(item.attempt);
    if (group) group.push(item); else groups.set(item.attempt,[item]);
  }
  // Pilot reservations apply across all customers and periods. Activity only contains 100 rows.
  const pilotEvents=new Map<string,Attempt>();
  if (snapshot.mode==='PILOT') {
    for (const item of [...snapshot.activity,...snapshot.reports.flatMap(report=>report.distribution)].sort(newest)) {
      if (item.mode==='PILOT' && !pilotEvents.has(item.attempt)) pilotEvents.set(item.attempt,item);
    }
  }
  const pilotReason=snapshot.mode!=='PILOT' ? '' :
    [...pilotEvents.values(),...Object.values(local)].some(item=>item.mode==='PILOT' &&
      (!item.attempt || finished.has(item.event) || unresolved.has(item.event)))
      ? 'A pilot attempt is already complete or awaiting verification. Check Activity before continuing.' : '';
  const latest = (item:Report) => {
    const recorded=reportEvent(item,snapshot.mode);
    return recorded && unresolved.has(recorded.event) ? recorded : local[keyFor(item)] || recorded;
  };
  const duplicateFor = (item:Report) => {
    const attempt=latest(item);
    return Boolean(attempt && (!attempt.attempt || finished.has(attempt.event) || unresolved.has(attempt.event)));
  };
  function simulationAttemptToRepeat(item:Report) {
    if (snapshot.mode!=='SIMULATION' || billingBlocks(item).length) return undefined;
    const attempt=latest(item);
    return attempt?.event==='Simulated' ? attempt.attempt : undefined;
  }
  function reviewBlocked(item:Report) {
    return duplicateFor(item) && (!preview?.simulationAfter || preview.simulationAfter!==simulationAttemptToRepeat(item));
  }

  const needsReview=(item:Report)=>!duplicateFor(item) && !billingBlocks(item).length;
  const pending=matches.filter(needsReview);
  const visible=pendingOnly ? pending : matches;
  async function filterQueue(onlyPending:boolean) {
    if(operation.current || pendingDiscard.current || onlyPending===pendingOnly)return;
    if(onlyPending && (!report || !pending.includes(report))){
      if(!await mayLeave('email') || operation.current)return;
      setReportId(pending[0]?keyFor(pending[0]):'');
      resetPreview();
    }
    setPendingOnly(onlyPending);
  }
  async function editRecipient(item:Report) {
    if(!await navigate('Customers'))return;
    setCustomerSearch('');
    await pickCustomer(item.scope);
    focus('pic');
  }
  function announce(text:string,error=false) {
    setNotice({text,error});

  }
  function detail(section:Panel,open:boolean) {
    setDetails(value=>({...value,[section]:open}));
  }
  function focus(id:string) {
    requestAnimationFrame(()=>(id==='review-slides'?document.querySelector<HTMLElement>('[data-review-slides]'):document.getElementById(id))?.focus({preventScroll:true}));
  }
  function enterDetail(section:Panel,id:string) {
    if (compactPanel(section)) {
      if (!details[section]) listScroll.current[section]=window.scrollY;
      window.scrollTo(0,0);
      focus(id);
    }
    detail(section,true);
  }
  function resetPreview(state:PreviewState='unexported',message='') {
    reviewGeneration.current++;
    setAccepted(null);
    setView('Slides');
    setPreview(null);
    setFileState(state);
    setFileError(message);
    setEmail(blank);
    setRecipientEdits(null);
    setEmailError(null);
  }
  function invalidateSlides(message:string) {
    if (emailDirty && copy) interruptedDrafts.current.set(reportId,{...email,mode:snapshot.mode,
      recipient:copy.recipient,mappedRecipient:copy.mappedRecipient});
    resetPreview('stale',message);
  }
  function clearEmailEdit() {
    setAccepted(null);
    setRecipientEdits(null);
    if (copy) setEmail({subject:copy.subject,body:copy.body,html:copy.html});
    setEmailError(null);
  }
  function settleDiscard(yes:boolean) {
    const reply=pendingDiscard.current;
    pendingDiscard.current=null;
    setDiscard('');
    reply?.(yes);
  }
  async function mayLeave(kind:'email'|'mapping') {
    if (pendingDiscard.current) return false;
    if (kind==='email' ? emailDirty : mappingDirty) {
      const proceed=await new Promise<boolean>(resolve=>{
        pendingDiscard.current=resolve;
        setDiscard(kind==='email'?'Discard unsaved email changes?':'Discard unsaved Sales PIC changes?');
      });
      if (!proceed) return false;
    }
    if (kind==='email') clearEmailEdit();
    else { setMapping(mappingFor(customer));setMappingError(null); }
    return true;
  }
  async function run(name:Busy,perform:()=>Promise<void>,fail:(message:string)=>void=message=>announce(message,true)) {
    if (operation.current) return;
    operation.current=name;
    setBusy(name);
    try { await perform(); }
    catch (error) { if (mounted.current) fail(errorMessage(error)); }
    finally { operation.current=null;if(mounted.current)setBusy(null); }
  }
  async function readSnapshot() {
    const request=++readNumber.current;
    const fresh=await rpc('loadReportCenter');
    return mounted.current && request===readNumber.current ? fresh : null;
  }
  function applySnapshot(fresh:Snapshot, options:{ selected?:string; identity?:Pick<Report,'scope'|'month'>; afterApproval?:boolean }={}) {
    const previous=current.current;
    const first=previous===empty;
    const modeChanged=!first && previous.mode!==fresh.mode;
    const {selected=reportId,identity,afterApproval}=options;
    const initialReport=first && fresh.reports.find(item=>item.month===fresh.reports[0]?.month &&
      !billingBlocks(item).length && ![...finished,...unresolved].includes(reportEvent(item,fresh.mode)?.event || ''));
    const nextReport=identity ? fresh.reports.find(item=>item.scope===identity.scope && item.month===identity.month) :
      fresh.reports.find(item=>keyFor(item)===selected) || initialReport || fresh.reports[0];
    const nextId=nextReport ? keyFor(nextReport) : '';
    const resolvedCustomer=fresh.customers.find(item=>item.scope===customerId) || fresh.customers[0];
    const oldMapping=mappingFor(previous.customers.find(item=>item.scope===report?.scope));
    const newMapping=mappingFor(fresh.customers.find(item=>item.scope===report?.scope));
    if (modeChanged) { interruptedDrafts.current.clear();setLocal({}); }
    else {
      // A missing response has no attempt ID. Only a new scoped ledger entry can
      // replace it. Empty reads and old failed attempts are not proof of failure.
      setLocal(items=>Object.fromEntries(Object.entries(items).filter(([key,item])=>{
        const match=fresh.reports.find(report=>keyFor(report)===key);
        return !match?.distribution.some(row=>row.mode===item.mode &&
          (item.attempt ? row.attempt===item.attempt : row.attempt && !item.prior?.has(row.attempt)));
      })));
    }
    const currentEvent=nextReport && reportEvent(nextReport,fresh.mode);
    const reviewingRepeat=fresh.mode==='SIMULATION' && currentEvent?.event==='Simulated' &&
      currentEvent.attempt===preview?.simulationAfter;
    const noLongerActionable=!nextReport || billingBlocks(nextReport).length>0 ||
      Boolean(currentEvent && !reviewingRepeat && (finished.has(currentEvent.event) || unresolved.has(currentEvent.event)));
    const invalidate=nextId!==reportId || modeChanged ||
      (copy && (!sameMapping(oldMapping,newMapping) || noLongerActionable));
    if (!first && !afterApproval && invalidate) {
      interruptedDrafts.current.delete(reportId);
      resetPreview('stale',noLongerActionable?'Review status changed. Check this report before continuing.':'The report or recipient changed. Prepare the email again.');
    }
    current.current=fresh;
    setSnapshot(fresh);
    setLoaded(true);
    setLoadError('');
    setReportId(nextId);
    setCustomerId(resolvedCustomer?.scope || '');
    if (!mappingDirty || resolvedCustomer?.scope!==customerId) setMapping(mappingFor(resolvedCustomer));
    if (first) setPeriod(fresh.reports[0]?.month || '');
    if (!nextReport) detail('Reports',false);
    if (!resolvedCustomer) detail('Customers',false);
    if (!fresh.activity.some(item=>item.attempt===attemptId)) {
      setAttemptId([...fresh.activity].sort(newest)[0]?.attempt || '');
      if (!fresh.activity.length) detail('Activity',false);
    }
  }
  function refresh() {
    if(!loaded && !operation.current)setLoadError('');
    void run('load',async()=>{ const fresh=await readSnapshot();if(fresh)applySnapshot(fresh); },setLoadError);
  }
  function refreshActivity() {
    void run('load',async()=>{
      const fresh=await readSnapshot();
      if(!fresh)return;
      applySnapshot(fresh);
      if (!lookup.current) {announce('Activity refreshed.');return;}
      const { key,attempt }=lookup.current;
      const found=fresh.reports.find(item=>keyFor(item)===key);
      const updated=found?.distribution.find(row=>row.mode===attempt.mode &&
        (attempt.attempt ? row.attempt===attempt.attempt : !attempt.prior?.has(row.attempt)));
      if (updated?.attempt && fresh.activity.some(item=>item.attempt===updated.attempt)) {
        lookup.current=null;
        setAttemptId(updated.attempt);enterDetail('Activity','attempt-title');focus('attempt-title');
        announce('Activity refreshed.');
      } else {
        setAttemptId('');detail('Activity',false);
        announce('No matching attempt is visible. Do not retry. Refresh Activity and verify the distribution log.',true);
      }
    },()=>announce('Activity could not be refreshed. Check the connection and refresh Activity again.',true));
  }
  useEffect(()=>{
    mounted.current=true;
    refresh();
    return ()=>{ mounted.current=false;readNumber.current++;pendingDiscard.current?.(false); };
  // Initial snapshot. All subsequent reads go through the same operation guard.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  gmailRefresh.current=async()=>{
    if (operation.current || checkingGmail.current || window.document.visibilityState==='hidden' ||
        !current.current.gmailUrl || Date.now()-lastGmailCheck.current<60000) return;
    checkingGmail.current=true;
    lastGmailCheck.current=Date.now();
    const before=current.current;
    try {
      const result=await rpc('reconcileReportCenterGmail');
      if (!result.checked && !result.busy && !before.activity.some(entry=>gmailPending.has(entry.event))) lastGmailCheck.current=0;
      if (mounted.current && !operation.current && !emailDirty && !mappingDirty && current.current===before &&
          (result.checked || before.activity.some(entry=>gmailPending.has(entry.event)))) {
        await run('load',async()=>{
        const fresh=await readSnapshot();
          if (fresh) applySnapshot(fresh);
        });
      }
    } catch {
      // Activity retains manual verification when background verification is unavailable.
    } finally {
      checkingGmail.current=false;
    }
  };
  useEffect(()=>{
    if (!loaded) return;
    let timer:number|undefined;
    const check=()=>{
      window.clearTimeout(timer);
      if (window.document.visibilityState==='hidden' || checkingGmail.current) return;
      const wait=60000-(Date.now()-lastGmailCheck.current);
      if (wait>0 && current.current.activity.some(entry=>gmailPending.has(entry.event))) {
        timer=window.setTimeout(()=>void gmailRefresh.current(),wait);
      } else {
        void gmailRefresh.current();
      }
    };
    check();
    window.addEventListener('focus',check);
    window.document.addEventListener('visibilitychange',check);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener('focus',check);
      window.document.removeEventListener('visibilitychange',check);
    };
  },[loaded]);
  useEffect(()=>{
    if (!emailDirty && !mappingDirty && !notes.size) return;
    const guard=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',guard);
    return ()=>window.removeEventListener('beforeunload',guard);
  },[emailDirty,mappingDirty,notes.size]);

  async function navigate(next:Panel) {
    if (operation.current || pendingDiscard.current) return false;
    if (next===panel) return true;
    if (panel==='Reports' && !await mayLeave('email')) return false;
    if (panel==='Customers' && !await mayLeave('mapping')) return false;
    if (operation.current) return false;
    if (panel==='Activity') lookup.current=null;
    setNotice(null);
    setPanel(next);
    if (compactPanel(next)) window.scrollTo(0,0);
    return true;
  }
  async function pickReport(item:Report,keyboard=false) {
    if (operation.current || pendingDiscard.current) return;
    const id=keyFor(item);
    if (id!==reportId) {
      if (emailDirty && !await mayLeave('email')) return;
      if (operation.current) return;
      setNotice(null);setReportId(id);resetPreview();
    }
    enterDetail('Reports','record-title');
    if (keyboard) focus('record-title');
    window.scrollTo(0,0);
  }
  async function pickCustomer(scope:string,keyboard=false) {
    if (operation.current || pendingDiscard.current) return;
    if (scope!==customerId) {
      if (!await mayLeave('mapping') || operation.current) return;
      setCustomerId(scope);setMapping(mappingFor(snapshot.customers.find(item=>item.scope===scope)));
      setMappingError(null);setMappingFeedback('');
    }
    enterDetail('Customers','mapping-title');
    if (keyboard) focus('mapping-title');
  }
  function pickAttempt(id:string,keyboard=false) {
    if (operation.current) return;
    lookup.current=null;
    setAttemptId(id);enterDetail('Activity','attempt-title');
    if (keyboard) focus('attempt-title');
  }
  async function back(section:Panel) {
    if (operation.current || pendingDiscard.current) return;
    if (section==='Reports' && !await mayLeave('email')) return;
    if (section==='Customers' && !await mayLeave('mapping')) return;
    detail(section,false);
    requestAnimationFrame(()=>{
      const list=section==='Reports'?'report-search':section==='Customers'?'customer-search':'activity-search';
      if (listScroll.current[section]!==undefined) {
        document.querySelector<HTMLElement>('[data-section='+section.toLowerCase()+'] .list [aria-pressed=true]')?.focus({preventScroll:true});
        window.scrollTo(0,listScroll.current[section] || 0);
      } else document.getElementById(list)?.focus({preventScroll:true});
    });
  }

  function restoreEmail(currentCopy:EmailDraft,content:Email) {
    const unfinished=interruptedDrafts.current.get(reportId);
    interruptedDrafts.current.delete(reportId);
    if (unfinished?.mode===snapshot.mode && unfinished.recipient===currentCopy.recipient &&
        unfinished.mappedRecipient===currentCopy.mappedRecipient) {
      setEmail({subject:unfinished.subject,body:unfinished.body,html:unfinished.html});
    } else setEmail(content);
  }
  async function prepareFinal(sourceKey:string, simulationAfter?:string) {
    if (!report || !sourceKey || operation.current || pendingDiscard.current) return false;
    if (simulationAfter ? simulationAfter!==simulationAttemptToRepeat(report) : !needsReview(report)) return false;
    let ready=false;
    const generation=reviewGeneration.current;
    await run('export',async()=>{
      setNotice(null);
      setAccepted(null);
      setPreview(null);setFileState('unexported');setFileError('');
      let created:Preview;
      const args=[report.scope,report.month,report.deckId,sourceKey] as const;
      try { created=simulationAfter ? await rpc('createReportCenterPreview',...args,simulationAfter) :
        await rpc('createReportCenterPreview',...args); }
      catch (error) {
        if (!/select the current report revision/i.test(errorMessage(error))) throw error;
        const fresh=await readSnapshot();
        if (fresh) applySnapshot(fresh,{identity:report});
        resetPreview('stale','Review the current revision, then re-export the PDF.');
        return;
      }
      if (!mounted.current || generation!==reviewGeneration.current) return;
      if (simulationAfter && created.simulationAfter!==simulationAfter) throw new Error('The repeat simulation preview could not be confirmed.');
      const pdfUrl=safeLink(created.pdfUrl,'pdf');
      if (!pdfUrl || !created.token) throw new Error('The review PDF link is unavailable. Export again.');
      setPreview({...created,pdfUrl});
      restoreEmail(created,created);
      setFileState('ready');ready=true;
    },message=>{
      if (generation!==reviewGeneration.current) return;
      if (staleError.test(message)) invalidateSlides(message);
      else if (simulationAfter) {setView('Slides');announce(message,true);}
      else {setFileState('error');setFileError(message);}
    });
    return ready;
  }
  function pdfOpened(token:string,via:'drive'|'viewer'='viewer') {
    if (preview?.token===token) {setOpenedVia(via);setFileState('opened');}
  }
  function pdfStale(token:string,message:string) {
    if (preview?.token!==token) return;
    invalidateSlides(message);
    focus('review-slides');
  }
  function updateRecipient(field:keyof Routing,value:string) {
    if (operation.current || snapshot.mode==='PILOT') return;
    setAccepted(null);
    setRecipientEdits({...recipients,[field]:value});
  }
  function updateEmail(value:Email) {
    if (operation.current) return;
    setAccepted(null);
    setEmail(value);
    setEmailError(null);
  }
  async function approve(delivery?:{routing:Routing;saveDefaults:boolean}) {
    const viaGmail=nativeGmail;
    if ((viaGmail && (!delivery || !snapshot.gmailUrl)) ||
        !acknowledged || !report || !preview || !canSubmit(snapshot.mode) || pilotReason || operation.current || reviewBlocked(report) ||
        billingBlocks(report).length || fileState!=='opened' || pendingDiscard.current) return;
    const problem=checkEmail(email);
    if (problem) {setEmailError(problem);setAccepted(null);focus(problem.field);return;}
    void run(viaGmail?'gmail':'approve',async()=>{
      const reviewedRecipient=snapshot.mode==='PRODUCTION' ? preview.recipient : '';
      const args=[preview.token,email.subject,email.body,reviewedRecipient] as const;
      const result=viaGmail && delivery ? await rpc('sendReportCenterEmail',...args,delivery.routing,delivery.saveDefaults,email.html || '') :
        await rpc('approveReportCenterPreview',...args,snapshot.mode==='SIMULATION' && delivery ? delivery.routing : null,email.html || '');
      if (!mounted.current) return;
      if (!result?.attempt || !(viaGmail ? (gmailPending.has(result.event) || result.event==='Confirmed sent') : ['Simulated','Submitted','Unconfirmed'].includes(result.event))) {
        throw new Error('Missing approval outcome.');
      }
      setLocal(value=>({...value,[reportId]:{...result,mode:snapshot.mode}}));
      const index=visible.findIndex(item=>keyFor(item)===reportId);
      const next=result.event==='Simulated' && !preview.simulationAfter && index>=0
        ? [...visible.slice(index+1),...visible.slice(0,index)].find(needsReview) : undefined;
      if (!next && pendingOnly) setPendingOnly(false);
      resetPreview();
      if (next) {setReportId(keyFor(next));window.scrollTo(0,0);focus('record-title');}
      const message=viaGmail ? ('defaultsSaved' in result && result.defaultsSaved===false ?
        'Gmail accepted the email. Recipient defaults could not be saved.' :
        ['Gmail submitted','Confirmed sent'].includes(result.event) ? 'Gmail accepted the email. Check Activity for Sent verification.' :
        'The send outcome is unconfirmed. Verify in Activity before sending again.') :
        result.event==='Simulated' ? 'Simulation recorded. No email was sent.' :
        result.event==='Submitted' ? (snapshot.mode==='PILOT' ? 'Pilot submitted. Inbox delivery is unverified.' :
          'Email submitted to the Sales PIC. Inbox delivery is unverified.' +
          (result.archive?.status==='failed' ? ' The final PDF needs to be saved from Activity.' : '')) :
        'Submission unconfirmed. Check Activity.';
      announce(message+' '+report.name+' · '+monthLabel(report.month)+' · Revision '+report.revision+'.',
        !['Simulated','Submitted','Gmail submitted','Confirmed sent'].includes(result.event) || ('defaultsSaved' in result && result.defaultsSaved===false));
      try {
        const fresh=await readSnapshot();
        if(fresh) {
          applySnapshot(fresh,{selected:next?keyFor(next):reportId,afterApproval:true});
          if(viaGmail) {
            setPanel('Activity');setQuery('');setOutcomeFilter('');setAttemptId(result.attempt);enterDetail('Activity','attempt-title');
          }
        }
      }
      catch {setLoadError('Approval was recorded. Refresh to check Activity.');}
    },message=>{
      setAccepted(null);
      if (staleError.test(message)) {resetPreview('stale',message);focus('review-slides');}
      else if (/valid subject|valid.*message|without links/i.test(message)) {
        const field=/formatted message/i.test(message)?'body':'subject';
        setEmailError({field,text:message});focus(field);
      } else if (/billing eligibility|assign a sales pic|valid recipients|duplicate recipients|shorten the recipient list|internal domain|quota|disabled in this mode|customer no longer resolves|invalid billing month|report deck is unavailable|enable the advanced (slides|gmail) service|gmail (access is unavailable|mailbox does not match)|presentation (is unavailable|has no previewable slides)|apps script connection is unavailable|server function .* is unavailable/i.test(message)) announce(message,true);
      else {
        const rejected=/completed or unresolved/i.test(message);
        const prior=new Set(report.distribution.map(item=>item.attempt));
        setLocal(value=>({...value,[reportId]:{attempt:'',mode:snapshot.mode,prior,
          event:rejected?'Already reserved or completed':'Check Activity'}}));
        if (pendingOnly) setPendingOnly(false);
        resetPreview();
        announce(rejected ? 'An attempt already exists. Check Activity before continuing.' :
          'Approval could not be confirmed. Do not retry. Refresh Activity and verify the outcome.',true);
        focus('view-attempt');
      }
    });
  }
  function updateMapping(value:Mapping) {
    setMapping(value);setMappingError(null);setMappingFeedback('');
  }
  function saveMapping() {
    if (!customer || !mappingDirty || operation.current) return;
    const values={...mapping,pic:mapping.pic.trim(),email:mapping.email.trim().toLowerCase(),shortName:mapping.shortName.trim()};
    if ((values.enabled && !values.pic) || /^[=+@-]/.test(values.pic) || values.pic.length>100) {
      setMappingError({field:'pic',text:'Enter a plain Sales PIC name.'});focus('pic');return;
    }
    if ((values.enabled && !values.email) || (values.email && !/^[^\s,@]+@[^\s,@]+\.[^\s,@]+$/.test(values.email))) {
      setMappingError({field:'email-address',text:'Enter a valid internal email address.'});focus('email-address');return;
    }
    void run('mapping',async()=>{
      const saved=await rpc('saveReportCenterCustomer',customer.scope,values);
      if (!saved) throw new Error('The mapping could not be confirmed. Refresh before editing again.');
      if (!mounted.current) return;
      const affected=snapshot.reports.filter(item=>item.scope===customer.scope);
      for (const item of affected) interruptedDrafts.current.delete(keyFor(item));
      if (report?.scope===customer.scope && copy) resetPreview('stale','Customer settings changed. Export a fresh PDF.');
      const fresh={ ...snapshot,
        customers:snapshot.customers.map(item=>item.scope===customer.scope?{...item,...values}:item),
        reports:snapshot.reports.map(item=>item.scope===customer.scope?
          {...item,mappingReady:values.enabled && Boolean(values.pic && values.email)}:item),
      };
      if (![customer.name,values.shortName,values.pic,values.email].some(value=>value.toLowerCase().includes(customerTerm))) setCustomerSearch('');
      current.current=fresh;setSnapshot(fresh);setMapping(values);setMappingFeedback('Saved');
      announce('Customer settings saved.');
    },message=>{
      const field=/email|domain/i.test(message)?'email-address':/Sales PIC name/i.test(message)?'pic':/short name/i.test(message)?'short-name':undefined;
      setMappingError({field,text:message});if(field)focus(field);
    });
  }
  async function viewAttempt() {
    if (!report) return;
    const attempt=latest(report);
    if (!await navigate('Activity')) return;
    setQuery('');setOutcomeFilter('');
    if (attempt?.attempt && groups.has(attempt.attempt)) pickAttempt(attempt.attempt);
    else if (attempt) {
      lookup.current={key:reportId,attempt};
      setAttemptId('');detail('Activity',false);
      refreshActivity();
    }
  }
  function reconcile(entry:Attempt,sent:boolean,evidence:string) {
    if (operation.current || !belongsToAttempt(entry) || (sent && !canConfirmSent(entry.mode)) ||
        evidence.trim().length<10 || evidence.length>1000) return;
    void run('reconcile',async()=>{
      const saved=await rpc('reconcileReportCenterAttempt',entry.attempt,sent,evidence);
      if (!saved) throw new Error('The outcome could not be confirmed. Refresh Activity.');
      if (!mounted.current) return;
      editNote(entry.attempt);
      // Keep the recorded outcome visible if the following read fails.
      const event={...entry,time:new Date().toISOString(),event:sent?'Confirmed sent':'Confirmed not sent'};
      const interim={...current.current,activity:[event,...current.current.activity]};
      const resolvedKeys=interim.reports.filter(item=>item.distribution.some(attempt=>attempt.attempt===entry.attempt)).map(keyFor);
      setLocal(values=>Object.fromEntries(Object.entries(values).filter(([key])=>!resolvedKeys.includes(key))));
      current.current=interim;setSnapshot(interim);
      announce('Reconciliation recorded.');
      try {const fresh=await readSnapshot();if(fresh)applySnapshot(fresh);}
      catch {setLoadError('Outcome recorded. Refresh to verify Activity.');}
      focus('attempt-title');
    },error=>editNote(entry.attempt,{outcome:sent?'sent':'not-sent',evidence,error}));
  }

  function retryArchive(entry:Attempt) {
    void run('archive',async()=>{
      const result=await rpc('retryReportCenterArchive',entry.attempt);
      const fresh=await readSnapshot();
      if(fresh)applySnapshot(fresh);
      announce(result.status==='saved'?'Final PDF saved.':'The final PDF could not be saved. Check the report folder access.',result.status!=='saved');
    });
  }

  function verifyGmail(entry:Attempt) {
    void run('gmail',async()=>{
      const result=await rpc('verifyReportCenterGmailDelivery',entry.attempt);
      if(result.busy) {announce('Verification is already running. Check Activity again shortly.');return;}
      const fresh=await readSnapshot();
      if(fresh)applySnapshot(fresh);
      if(!result.verified) {announce(result.issue || 'No matching message in Gmail Sent yet.',Boolean(result.issue));return;}
      announce(result.archive?.status==='saved'?'Verified in Gmail Sent. The final PDF was archived.':
        'Verified in Gmail Sent. Save the final PDF from Activity.',result.archive?.status!=='saved');
    });
  }

  function clearFilters() {
    if (operation.current || pendingDiscard.current) return;
    setSearch('');setPendingOnly(false);setPeriod('');
    if (!report && snapshot.reports.length) {
      setReportId(keyFor(snapshot.reports[0]));resetPreview();
    }
  }

  async function changePeriod(next:string) {
    if (operation.current || pendingDiscard.current || next===period) return;
    if (report && next && next!==report.month) {
      if (emailDirty && !await mayLeave('email')) return;
      if (operation.current) return;
      const match=snapshot.reports.find(item=>item.month===next && item.name.toLowerCase().includes(search.trim().toLowerCase()));
      setReportId(match ? keyFor(match) : '');resetPreview();detail('Reports',false);
    }
    if (!report) {
      const match=snapshot.reports.find(item=>(!next || item.month===next) && item.name.toLowerCase().includes(search.trim().toLowerCase()));
      if (match) setReportId(keyFor(match));
    }
    setPendingOnly(false);
    setPeriod(next);
  }

  return { refreshActivity,pilotReason,openedVia,nativeGmail,
    acknowledged,acknowledge,clearFilters,view,setView,snapshot,loaded,loadError,refresh,panel,details,navigate,back,busy,notice,setNotice,report,visible,pending,pendingOnly,filterQueue,editRecipient,period,changePeriod,search,setSearch,
    pickReport,preview,fileState,fileError,prepareFinal,pdfOpened,pdfStale,invalidateSlides,latest,duplicateFor,simulationAttemptToRepeat,reviewBlocked,email,updateEmail,emailDirty,recipients,updateRecipient,
    emailError,approve,viewAttempt,customer,visibleCustomers,
    customerSearch,setCustomerSearch,pickCustomer,mapping,updateMapping,resetMapping:()=>updateMapping(mappingFor(customer)),mappingFeedback,mappingError,saveMapping,groups,
    attemptId,pickAttempt,query,setQuery,outcomeFilter,setOutcomeFilter,reconcile,retryArchive,verifyGmail,notes,editNote,discard,settleDiscard };
}
