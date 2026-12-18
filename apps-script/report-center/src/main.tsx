import { ComposerEditor } from '@/components/editorcn/composer-editor';
import { Item, ItemContent, ItemTitle, ItemDescription, ItemGroup } from '@/components/ui/item';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, CalendarDays, Presentation, RefreshCw, CircleAlert, FileText, LockKeyhole,
  Mail, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner, Startup, Paper, Progress } from './motion';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useCenter } from './use-center';
import { PdfViewer } from './pdf-viewer';
import { SlidesViewer, useSlideDocument } from './slides-viewer';
import type { Attempt, Report, Routing } from './rpc';
import { billingBlocks, belongsToAttempt, canConfirmSent, canSubmit, checkEmail, gmailPending, keyFor, monthLabel, outcomeLabel, timestamp, toneFor, unresolved } from './model';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Empty as EmptyState, EmptyDescription } from '@/components/ui/empty';
import { SidebarContent, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarInput } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';
import { WorkspaceShell } from './components/workspace-shell';
import './styles.css';

type Center = ReturnType<typeof useCenter>;

function Status({children,tone='neutral'}:{children:ReactNode;tone?:string}) {
  return <Badge variant="outline" className="state h-auto max-w-full whitespace-normal border-0 p-0 font-normal" data-tone={tone}><span aria-hidden="true"/>{children}</Badge>;
}
function Notice({children,tone='warning',live=false}:{children:ReactNode;tone?:string;live?:boolean}) {
  return <Alert variant={tone==='blocked'?'destructive':'default'} className={tone==='blocked'?
    'notice mt-3 bg-destructive/5':'notice mt-3 border-0 bg-amber-50 px-3 py-2 text-amber-950'} role={live?(tone==='blocked'?'alert':'status'):undefined}>
    <CircleAlert aria-hidden="true"/><AlertDescription className="text-[13px] text-inherit wrap-anywhere">{children}</AlertDescription>
  </Alert>;
}
function Empty({text,children}:{text:string;children?:ReactNode}) {
  return <EmptyState className="gap-2 p-6 md:p-8"><EmptyDescription>{text}</EmptyDescription>{children}</EmptyState>;
}
function FilterSelect({calendar=false,...props}:React.ComponentProps<typeof NativeSelect> & {calendar?:boolean}) {
  return <div className="filter-select relative flex min-w-0 items-center [&>[data-slot=native-select-wrapper]]:w-full">
    {calendar && <CalendarDays aria-hidden="true" className="pointer-events-none absolute left-3 z-1 size-4 text-muted-foreground"/>}
    <NativeSelect {...props} className={calendar?'bg-background pl-9':'bg-background'}/>
  </div>;
}
function SearchField({id,label,value,change,disabled,open}:{open?:()=>void;id:string;label:string;value:string;change:(value:string)=>void;disabled:boolean}) {
  return <div className="search-control"><Search size={15} aria-hidden="true"/>
    <Input id={id} type="search" autoComplete="off" aria-label={label} placeholder={label} title={id==='activity-search'?'Search by customer, recipient, month or attempt ID':undefined} value={value}
      enterKeyHint="go" onKeyDown={event=>{if(event.key==="Enter" && !event.nativeEvent.isComposing) open?.();}} disabled={disabled} onChange={event=>change(event.target.value)}/>
  </div>;
}
function ReportStatus({report,center}:{report:Report;center:Center}) {
  const event=center.latest(report);
  if(event && unresolved.has(event.event))return <Status tone="warning">{outcomeLabel(event)}</Status>;
  if (billingBlocks(report).length) return <Status tone="blocked">Blocked</Status>;
  if (event) return <Status tone={toneFor(event)}>{outcomeLabel(event)}</Status>;

  return <Status>Pending review</Status>;
}
function recipientLabel(mode:string) {
  return mode==='SIMULATION'?'Simulated recipient':mode==='PILOT'?'Test recipient':mode==='PRODUCTION'?'Sales PIC recipient':'Recipient';
}
function EmailComposer({center,paused,close}:{center:Center;close:()=>void;paused:boolean}) {
  const { preview,report }=center;
  const email=preview;
  const mode=center.snapshot.mode;
  const [confirm,setConfirm]=useState(false);
  const [saveDefaults,setSaveDefaults]=useState(false);
  const fields=['to','cc','bcc'] as const;
  const routing=Object.fromEntries(fields.map(field=>[field, center.recipients[field].split(/[;,\s]+/).filter(Boolean)
    .map(value=>value.toLowerCase())])) as Routing;
  const recipients=fields.flatMap(field=>routing[field]);
  const recipientIssue=!routing.to.length?'Enter at least one To address.':
    fields.some(field=>routing[field].length>20)?'Use up to 20 addresses per field.':
    recipients.some(value=>value.length>254 || !/^[^\s,@<>]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value))?
      'Enter valid email addresses.':new Set(recipients).size!==recipients.length?'Remove duplicate recipients.':'';
  if(!email || !report)return null;
  const locked=!canSubmit(mode);
  const emailIssue=checkEmail(center.email);
  const duplicate=center.reviewBlocked(report);
  const reason=paused?'Verify Slides again before approving.':center.pilotReason || (locked?'Email distribution is locked.':duplicate?'An attempt already exists. Check Activity.' :
    billingBlocks(report).length || (mode==='PRODUCTION' && !email.recipient)?'Resolve the billing or mapping issue before approving.' :
    center.fileState!=='opened'?'Open the PDF before approving.':emailIssue?emailIssue.text:
    mode==='PRODUCTION' && !center.snapshot.gmailUrl?'Gmail sending is unavailable.':recipientIssue);
  const label=mode==='SIMULATION'?'Approve & simulate':mode==='PILOT'?'Approve & send test':
    mode==='PRODUCTION'?'Approve & send':'Distribution disabled';
  const confirmLabel=mode==='SIMULATION'?'Simulate email':mode==='PILOT'?'Send test email':'Send email';
  return <section className="composer" aria-labelledby="composer-title">
    <header className="composer-heading">
      <h2 tabIndex={-1} id="composer-title">Compose email</h2>
      <Button type="button" size="icon" variant="ghost" aria-label="Close email" title="Close email and return to slides" disabled={Boolean(center.busy)} onClick={close}><X/></Button>
    </header>
    <dl className="composer-context">
      <div><dt>{mode==='PRODUCTION'?'From':'Sales PIC'}</dt><dd>{(mode==='PRODUCTION'?preview?.sender:email.mappedRecipient) || 'Unassigned'}</dd></div>
    </dl>
    <div className="mail-scroll" role="region" aria-label="Email content" tabIndex={0}>
      <div id="message-content" className="composer-content">
        {canSubmit(mode) && <div className="composer-addresses">
          {fields.map(field=><div key={field} className="composer-field">
            <Label htmlFor={'email-'+field}>{({to:'To',cc:'Cc',bcc:'Bcc'})[field]}</Label>
            <input id={'email-'+field} placeholder={field==='to'?'name@example.com':'Optional'}
              autoComplete="off" spellCheck={false} maxLength={4000} value={center.recipients[field]} disabled={Boolean(center.busy)||mode==='PILOT'}
              aria-describedby="composer-recipient-help" onChange={event=>center.updateRecipient(field,event.target.value)}/>
          </div>)}
          <p id="composer-recipient-help" className="composer-help">{mode==='PILOT'?'Only the operator receives pilot emails.':'Separate internal addresses with commas.'}</p>
        </div>}
        <div className="composer-field composer-subject"><Label htmlFor="subject">Subject</Label>
          <textarea id="subject" rows={2} value={center.email.subject} maxLength={180} disabled={Boolean(center.busy)}
            aria-invalid={center.emailError?.field==='subject'} aria-describedby={center.emailError?.field==='subject'?'email-error':undefined}
            onKeyDown={event=>{if(event.key==='Enter')event.preventDefault();}}
            onChange={event=>center.updateEmail({...center.email,subject:event.target.value.replace(/[\r\n]+/g,' ')})}/></div>
        {center.emailError?.field==='subject' && <p id="email-error" className="error" role="alert">{center.emailError.text}</p>}
        <ComposerEditor body={center.email.body} html={center.email.html} disabled={Boolean(center.busy)}
          error={center.emailError?.field==='body'?center.emailError.text:undefined}
          onChange={(body,html)=>center.updateEmail({...center.email,body,html})}/>
        {preview?.reference && <p className="composer-help">{preview.reference}</p>}
      </div>
    </div>
    {preview && <div className="composer-attachment"><FileText aria-hidden="true" size={16}/>
      <span className="sr-only">Attachment</span><p>{preview.filename}</p>
    </div>}
    {preview && !paused && !center.pilotReason && !locked && !duplicate && center.fileState==='opened' &&
      <Label className="review-check">
        <Checkbox className="size-[17px] border-muted-foreground" checked={center.acknowledged} disabled={Boolean(center.busy)}
          onCheckedChange={value=>center.acknowledge(value===true)}/>
        I checked the final PDF, recipients and email
      </Label>}
    <div className="composer-footer">
      <div className="composer-status">
        <p><LockKeyhole size={13}/>{mode==='PILOT'?'Operator only':mode==='SIMULATION'?
          'No email will be sent':mode==='PRODUCTION'?'Sends email now':'Distribution locked'}</p>
        {preview && reason && <p id="approval-reason">{reason}</p>}
      </div>
      {duplicate ? <Button id="view-attempt" variant="outline" disabled={Boolean(center.busy)} onClick={()=>void center.viewAttempt()}>{center.latest(report)?.attempt?'View attempt':'Check Activity'}</Button>:
          <Button id="approve" className="approve" aria-describedby={preview && reason?'approval-reason':undefined}
            disabled={Boolean(center.busy)||Boolean(reason)||!center.acknowledged} onClick={()=>{setSaveDefaults(false);setConfirm(true);}}>{center.busy==='approve'?<><Spinner/>{mode==='SIMULATION'?'Simulating…':mode==='PILOT'?'Sending test…':'Sending…'}</>:label}</Button>}
    </div>
    {canSubmit(mode) && preview && <Dialog open={confirm} onOpenChange={setConfirm}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{confirmLabel}</DialogTitle>
          <DialogDescription>{report.name} · {monthLabel(report.month)} · Revision {report.revision}</DialogDescription>
        </DialogHeader>
        <dl className="grid gap-2 wrap-anywhere">
          {fields.map(field=><div key={field}><dt className="font-medium">{({to:'To',cc:'Cc',bcc:'Bcc'})[field]}</dt>
            <dd>{routing[field].join(', ') || 'None'}</dd></div>)}
          <div><dt className="font-medium">Subject</dt><dd>{center.email.subject}</dd></div>
          <div><dt className="font-medium">Attachment</dt><dd>{preview.filename}</dd></div>
        </dl>
        {mode==='PRODUCTION' && !routing.to.includes(preview.recipient) && <Notice>The assigned Sales PIC ({preview.recipient}) is missing from To.</Notice>}
        {mode==='SIMULATION' && <Notice>This simulation records the review. No email is sent and no recipient defaults are saved.</Notice>}
        {mode==='PILOT' && <Notice>This test email goes to the operator. Customer defaults are unchanged.</Notice>}
        <Label className="flex items-start gap-2">
          <Checkbox checked={saveDefaults} disabled={mode==='PILOT'} onCheckedChange={value=>setSaveDefaults(value===true)}/>
          Save To, Cc and Bcc for future reports for {report.name}
        </Label>
        <DialogFooter><Button variant="outline" onClick={()=>setConfirm(false)}>Back</Button>
          <Button disabled={Boolean(reason)||!center.acknowledged||Boolean(center.busy)}
            onClick={()=>{setConfirm(false);void center.approve({routing,saveDefaults});}}>{confirmLabel}</Button></DialogFooter>
      </DialogContent>
    </Dialog>}
  </section>;
}

type ReviewView = 'Slides'|'FinalPDF';
function ReportReview({center,report,enabled}:{center:Center;report:Report;enabled:boolean}) {
  const {view,setView}=center;
  const staleShown=useRef(false);
  const [wide,setWide]=useState(()=>matchMedia('(min-width: 1280px)').matches);
  useEffect(()=>{
    const query=matchMedia('(min-width: 1280px)');
    const sync=()=>setWide(query.matches);
    query.addEventListener('change',sync);
    return ()=>query.removeEventListener('change',sync);
  },[]);
  const reviewing=view==='FinalPDF';
  const paired=wide && reviewing;
  const {preview}=center;
  const document=useSlideDocument(report,enabled,message=>{
    center.invalidateSlides(message);
    setView('Slides');
  });
  const source=document.manifest?.key;
  const last=center.latest(report);
  const paused=Boolean(document.problem && source);
  useEffect(()=>{if(paused)center.acknowledge(false);},[paused]);
  const actionDisabled=paused || Boolean(center.busy) || !source || document.loading;
  useEffect(()=>{
    if (center.fileState!=='stale') {staleShown.current=false;return;}
    if (staleShown.current || !/slides changed|current revision/i.test(center.fileError))return;
    staleShown.current=true;
    setView('Slides');
    void document.refresh();
  },[center.fileState,center.fileError,view,document]);
  async function changeView(next:ReviewView, simulationAfter?:string) {
    if (center.busy || next===view || (!source && next!=='Slides')) return;
    if (next==='Slides') center.acknowledge(false);
    setView(next);
    window.scrollTo(0,0);
    requestAnimationFrame(()=>window.document.querySelector<HTMLElement>(
      next==='Slides'?'.slide-stage':'.review-pane[data-final]'
    )?.focus({preventScroll:true}));
    if (next==='FinalPDF' && source && !preview) await center.prepareFinal(source,simulationAfter);
  }
  const repeatAttempt=center.simulationAttemptToRepeat(report);
  const action=view==='Slides' && (center.duplicateFor(report) || !billingBlocks(report).length) && (
    <div className={(wide?"slide-action":"review-footer slide-next")+(repeatAttempt?" flex-wrap":"")}>
          {last && center.duplicateFor(report) ? <><span className="meta">{outcomeLabel(last)}</span>
            <Button id="view-attempt" variant="outline" disabled={Boolean(center.busy)} onClick={()=>void center.viewAttempt()}>{last.attempt?'View attempt':'Check Activity'}</Button>
            {repeatAttempt && <Button disabled={actionDisabled} onClick={()=>void changeView('FinalPDF',repeatAttempt)}>
              {preview?'Resume review':'Run simulation again'}</Button>}</> :
            <Button disabled={actionDisabled} onClick={()=>void changeView('FinalPDF')}>{preview?'Resume review':'Compose email'} <ArrowRight/></Button>}
        </div>
  );
  function reviewSlides() {setView('Slides');void document.refresh();}
  return <>
    {center.pilotReason && <Notice>{center.pilotReason} <Button variant="link" className="h-auto p-0 text-inherit underline" disabled={Boolean(center.busy)} onClick={()=>void center.navigate('Activity')}>Activity</Button></Notice>}
    {paused && <Notice live>Cannot verify Slides. Approval paused. <Button variant="link" disabled={document.loading} className="h-auto p-0 text-inherit underline" onClick={()=>void document.refresh()}>Retry verification</Button></Notice>}
    {center.fileState==='stale' && center.fileError && <Notice live>{center.fileError}</Notice>}
    <section className="review-space" aria-label="Document review" data-paired={paired} data-reviewing={reviewing}>
      <div className="review-pane" hidden={reviewing} tabIndex={-1} data-review-slides="">
        {enabled && <SlidesViewer action={wide && action} report={report} document={document} disabled={Boolean(center.busy)}/>}
        {!wide && action}
      </div>
      <div className="review-pane" data-final="" tabIndex={-1} hidden={view!=='FinalPDF'}>
        {!paired && <Button variant="ghost" size="sm" className="self-end mb-1" aria-label="Close PDF" title="Return to slides" disabled={Boolean(center.busy)} onClick={()=>void changeView('Slides')}><X/></Button>}
        {preview ? <>
          <div className="final-identity"><FileText size={17}/><div><h2 title={preview.filename}>{paired?"Final attachment":preview.filename}</h2>
            <span className="meta">Final PDF · Revision {report.revision}</span></div>
            <Status tone={center.acknowledged?'success':'neutral'}>{center.acknowledged?'Acknowledged':center.fileState==='opened'?(center.openedVia==='drive'?'Drive link opened':'PDF displayed'):'PDF ready'}</Status>
          </div>
          <PdfViewer key={preview.token} preview={preview} onOpened={center.pdfOpened} onStale={(token,message)=>{
            center.pdfStale(token,message);reviewSlides();
          }}/>
        </> : center.busy==='export' ? <div className="review-loading" ><Progress label="Generating PDF"/><span role="status">Preparing final PDF…</span><Paper label="Waiting for PDF"/></div>:
          <><Empty text={center.fileError || 'The final PDF is not ready.'}/>
          <Button variant="outline" disabled={Boolean(center.busy)||!source} onClick={()=>{
            if (center.fileState==='stale')reviewSlides();else if(source)void center.prepareFinal(source);
          }}>{center.fileState==='stale'?'Back to Slides':'Retry final PDF'}</Button></>}
      </div>
      <aside className="review-pane mail-panel" aria-label="Email review" hidden={!reviewing}>
        {preview && <EmailComposer key={preview.token} close={()=>void changeView('Slides')} paused={paused} center={center}/>}
      </aside>
    </section>
  </>;
}
// Adapted from shadcn/ui MailList. Report identity and eligibility replace message labels.
function ReportQueue({center}:{center:Center}) {
  const selected=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const row=selected.current;
    if(row && matchMedia('(min-width:768px)').matches) row.scrollIntoView({block:'nearest'});
  },[center.report,center.period,center.pendingOnly,center.search]);
  const periods=[...new Set(center.snapshot.reports.map(item=>item.month))];
  return <>
    <SidebarHeader className="gap-2.5 px-3 pt-3 pb-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Review queue</h2>
        <span className="meta">{center.visible.length} {center.visible.length===1?'report':'reports'}</span>
      </div>
      <div className="search-control"><Search size={15} aria-hidden="true"/><SidebarInput id="report-search" aria-label="Search customers" placeholder="Search customers" type="search"
        autoComplete="off" enterKeyHint="go" onKeyDown={event=>{
          if(event.key==='Enter' && !event.nativeEvent.isComposing && center.visible.length) void center.pickReport(center.visible[0],true);
        }} value={center.search} disabled={Boolean(center.busy)} onChange={event=>center.setSearch(event.target.value)}/></div>
      <Label className="sr-only" htmlFor="period">Reporting period</Label>
      <FilterSelect calendar id="period" value={center.period} onChange={event=>void center.changePeriod(event.target.value)} disabled={Boolean(center.busy)}>
        <NativeSelectOption value="">All periods</NativeSelectOption>{periods.map(value=><NativeSelectOption key={value} value={value}>{monthLabel(value)}</NativeSelectOption>)}
        </FilterSelect>
      <div className="flex rounded-lg bg-muted p-1" role="group" aria-label="Queue filter">
        {[false,true].map(only=><Button key={String(only)} size="sm" variant="ghost"
          className="flex-1 text-xs text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs max-md:min-h-10"
          disabled={Boolean(center.busy)} onClick={()=>void center.filterQueue(only)} aria-pressed={center.pendingOnly===only}>
          {only?'To review ('+center.pending.length+')':'All reports'}</Button>)}
      </div>
    </SidebarHeader>
    <SidebarContent className="gap-0">
      <SidebarGroup className="px-0 py-0">
        <SidebarGroupContent className="flex flex-col gap-1 px-2 pb-5">
          {center.visible.map(item=><Button variant="ghost" ref={center.report===item?selected:null} key={keyFor(item)} type="button"
            className="queue-row h-auto whitespace-normal flex w-full flex-col items-start gap-1 rounded-md border border-transparent px-3 py-2.5 text-left text-sm leading-snug transition-colors hover:bg-accent focus-visible:outline-offset-[-2px] disabled:opacity-60"
            aria-pressed={center.report===item} disabled={Boolean(center.busy)} onClick={event=>void center.pickReport(item,event.detail===0)}>
            <span className="w-full font-medium tracking-[-.01em] wrap-anywhere">{item.name}</span>
            <span className="queue-meta"><ReportStatus center={center} report={item}/>
              {item.quality.warnings.length>0 && <CircleAlert size={14} className="text-amber-800" role="img" aria-label="Data warning"/>}
              <span className="ml-auto">{!center.period && monthLabel(item.month)+' · '}v{item.revision}</span>
            </span>
          </Button>)}
          {!center.visible.length && <Empty text={center.pendingOnly && !center.search?'No reports ready for review.':center.snapshot.reports.length?'No reports match these filters.':'No reports yet.'}>
            {(center.search || center.period || center.pendingOnly) && <Button variant="ghost" disabled={Boolean(center.busy)} onClick={center.clearFilters}>Clear filters</Button>}
          </Empty>}
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>
  </>;
}

function RecordHeader({center,report}:{center:Center;report:Report}) {
  const slides=center.view==='Slides';
  const StageIcon=slides?Presentation:FileText;
  return <header className="record-head"><h1 id="record-title" tabIndex={-1}>{report.name}</h1><p className="record-meta">
          <span>{monthLabel(report.month)}</span>
          <Badge variant="secondary" className="h-5 rounded px-1.5 font-medium tabular-nums"><span className="sr-only">Revision </span>v{report.revision}</Badge>
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground"><StageIcon size={14} aria-hidden="true" className="text-muted-foreground"/>{slides?'Review slides':'Review PDF & email'}</span>
          {(center.duplicateFor(report)||billingBlocks(report).length>0) && <ReportStatus center={center} report={report}/>}
        </p></header>;
}
function Reports({center,mobile}:{center:Center;mobile:boolean}) {
  const report=center.report;
  const assigned=center.snapshot.customers.find(item=>item.scope===report?.scope);
  return <section data-section="reports" aria-busy={Boolean(center.busy)} className="work reports" data-detail={center.details.Reports}>
    {mobile && <aside className="list" aria-label="Review queue"><ReportQueue center={center}/></aside>}
    <div className="detail report-detail">
      {report && (center.visible.includes(report) || center.emailDirty) ? <article className="report-record" key={keyFor(report)}>
        {mobile && <RecordHeader center={center} report={report}/>}
        {report.quality.blocks.map(message=><Notice key={message} tone="blocked">{message}</Notice>)}
        {!report.mappingReady && <Notice tone="blocked">{!assigned?.pic || !assigned.email?'Assign a Sales PIC.':!assigned.enabled?'Distribution is disabled.':'Check the Sales PIC address.'}
          {center.snapshot.customers.some(item=>item.scope===report.scope) &&
            <Button variant="link" className="h-auto px-1 py-0 text-inherit underline" disabled={Boolean(center.busy)}
              onClick={()=>void center.editRecipient(report)}>Edit Sales PIC</Button>}</Notice>}
        {report.quality.warnings.map(message=><Notice key={message}>{message}</Notice>)}
        <ReportReview center={center} report={report} enabled={!mobile || center.details.Reports}/>
      </article>:<Empty text={center.visible.length?'Select a report or press Enter in search to open the first match.':center.snapshot.reports.length?'No matching reports.':'No reports yet.'}/>}
    </div>
  </section>;
}
function Customers({center}:{center:Center}) {
  const {customer,mapping}=center;
  const dirty=Boolean(customer && (mapping.pic!==customer.pic || mapping.email!==customer.email ||
    mapping.enabled!==customer.enabled || mapping.shortName!==(customer.shortName || '')));
  const issue=center.mappingError;
  const [filter,setFilter]=useState('');
  const rows=center.visibleCustomers.filter(item=>filter==='missing'?(!item.pic || !item.email):filter==='off'?!item.enabled:true);
  useEffect(()=>{if(center.mappingFeedback && !dirty)setFilter('');},[center.mappingFeedback,dirty]);
  const shown=customer && (dirty || rows.includes(customer));
  return <section data-section="customers" className="work register" aria-busy={Boolean(center.busy)} data-detail={center.details.Customers && Boolean(shown)}>
    <section className="list data-panel" aria-labelledby="customers-title">
      <h1 id="customers-title">Customers</h1>
      <div className="filters">
        <SearchField id="customer-search" label="Customer, PIC or email" value={center.customerSearch} open={()=>{if(rows.length) void center.pickCustomer(rows[0].scope,true);}} change={center.setCustomerSearch} disabled={Boolean(center.busy) || dirty}/>
        <FilterSelect aria-label="Customer filter" value={filter} disabled={Boolean(center.busy)||dirty} onChange={e=>setFilter(e.target.value)}>
          <NativeSelectOption value="">All customers</NativeSelectOption>
          <NativeSelectOption value="missing">Missing Sales PIC</NativeSelectOption>
          <NativeSelectOption value="off">Distribution disabled</NativeSelectOption>
        </FilterSelect>
      </div>
      {!!rows.length ? <Table><TableHeader className="bg-muted"><TableRow><TableHead scope="col">Customer</TableHead>
        <TableHead scope="col">Sales PIC</TableHead><TableHead scope="col">Distribution</TableHead></TableRow></TableHeader>
        <TableBody>{rows.map(item=><TableRow key={item.scope} data-state={center.details.Customers && customer===item?'selected':undefined}>
          <TableCell><Button variant="ghost" type="button" className="row-link block h-auto whitespace-normal rounded-none p-0 hover:bg-transparent" aria-pressed={center.details.Customers && customer===item}
            disabled={Boolean(center.busy)} onClick={()=>void center.pickCustomer(item.scope)}>{item.name}</Button></TableCell>
          <TableCell>{item.pic && item.email ? <>{item.pic}<span className="meta block max-[1050px]:hidden">{item.email}</span></> : 'Not assigned'}</TableCell><TableCell><Status tone={item.enabled && item.pic && item.email?'success':'neutral'}>{!item.enabled?'Disabled':item.pic && item.email?'Enabled':'Needs Sales PIC'}</Status></TableCell>
        </TableRow>)}</TableBody></Table>:<Empty text={center.snapshot.customers.length?'No customers match.':'No customers yet.'}>
      {(center.customerSearch || filter) && <Button variant="outline" onClick={()=>{center.setCustomerSearch('');setFilter('');}}>Clear search</Button>}
    </Empty>}
    </section>
    <aside className="detail inspector" key={customer?.scope}>{customer && shown && <>
      <Button className="float-right max-[1050px]:hidden" type="button" size="icon" variant="ghost" aria-label="Close editor" title="Close editor" disabled={Boolean(center.busy)} onClick={()=>void center.back('Customers')}><X/></Button>
      <h2 id="mapping-title" tabIndex={-1}>Sales PIC</h2><p className="inspect-name">{customer.name}</p>
      <form className="mapping-form" noValidate onSubmit={event=>{event.preventDefault();center.saveMapping();}}>
        <Label htmlFor="short-name">Short name</Label><Input id="short-name" value={mapping.shortName}
          disabled={Boolean(center.busy)} maxLength={40} placeholder={customer.name}
          aria-invalid={issue?.field==='short-name'} aria-describedby={issue?.field==='short-name'?'mapping-error':undefined}
          onChange={event=>center.updateMapping({...mapping,shortName:event.target.value})}/>
        <Label htmlFor="pic">Name</Label><Input id="pic" value={mapping.pic} disabled={Boolean(center.busy)} maxLength={100}
          aria-invalid={issue?.field==='pic'} aria-describedby={issue?.field==='pic'?'mapping-error':undefined}
          onChange={event=>center.updateMapping({...mapping,pic:event.target.value})}/>
        <Label htmlFor="email-address">Email</Label><Input id="email-address" type="email" value={mapping.email} disabled={Boolean(center.busy)}
          aria-invalid={issue?.field==='email-address'} aria-describedby={issue?.field==='email-address'?'mapping-error':undefined}
          onChange={event=>center.updateMapping({...mapping,email:event.target.value})}/>
        <div className="eligibility"><div><Label htmlFor="eligible">Allow distribution</Label>
          <p className="meta">{mapping.enabled?'Enabled for this customer':'Disabled for this customer'}</p></div>
          <Switch id="eligible" checked={mapping.enabled} disabled={Boolean(center.busy)}
            onCheckedChange={enabled=>center.updateMapping({...mapping,enabled})}/></div>
        {issue && <p id="mapping-error" className="error" role="alert">{issue.text}</p>}
        <div className="actions"><Button disabled={!dirty || Boolean(center.busy)} type="submit">
          {center.busy==='mapping'?<><Spinner/>Saving…</>:'Save changes'}</Button>
          {dirty && <Button type="button" variant="outline" disabled={Boolean(center.busy)} onClick={center.resetMapping}>Reset</Button>}
          <span role="status" className="meta">{dirty && !center.mappingFeedback?'Unsaved changes':center.mappingFeedback}</span></div>
      </form>
    </>}</aside>
  </section>;
}
function Reconciliation({entry,center}:{entry:Attempt;center:Center}) {
  const {outcome,evidence,error}=center.notes.get(entry.attempt) || {outcome:'',evidence:'',error:''};
  return <>
    <Notice>{entry.mode==='SIMULATION'?'No email was sent. Check the attempt ID in the log before closing this simulation.':'Check Sent mail and the recipient using the time and reference. If uncertain, leave this unresolved. Do not resend.'}</Notice>
    <form className="mapping-form" onSubmit={event=>{event.preventDefault();center.reconcile(entry,outcome==='sent',evidence);}}>
      <Label htmlFor="outcome">Reconciliation outcome</Label><FilterSelect id="outcome" value={outcome}
        disabled={Boolean(center.busy)} onChange={event=>center.editNote(entry.attempt,{evidence,outcome:event.target.value,error:''})}>
        <NativeSelectOption value="">Select confirmed outcome</NativeSelectOption><NativeSelectOption value="not-sent">Confirmed not sent</NativeSelectOption>
        {canConfirmSent(entry.mode) && <NativeSelectOption value="sent">Confirmed sent</NativeSelectOption>}</FilterSelect>
      <Label htmlFor="evidence">What did you verify?</Label><Textarea id="evidence" rows={3} value={evidence} maxLength={1000}
        disabled={Boolean(center.busy)} onChange={event=>center.editNote(entry.attempt,{outcome,evidence:event.target.value,error:''})}/>
      {error && <p role="alert" className="error">{error}</p>}
      <Button disabled={Boolean(center.busy)||!outcome||evidence.trim().length<10}>
        {center.busy==='reconcile'?<><Spinner/>Recording…</>:'Record outcome'}</Button>
      {(evidence || outcome) && <div className="flex items-center justify-between gap-2"><span className="meta">{evidence.trim().length<10 ? 'Enter at least 10 characters.' : 'Unsaved in this tab'}</span>
        <Button type="button" variant="ghost" size="sm" disabled={Boolean(center.busy)} onClick={()=>center.editNote(entry.attempt)}>Clear draft</Button></div>}
    </form>
  </>;
}
function ActivityIdentity({item,detail=false}:{item:Attempt;detail?:boolean}) {
  return <span className="activity-identity">
    {monthLabel(item.month)}
    <Badge variant="secondary" className="h-5 rounded px-1.5 font-medium tabular-nums" aria-label={'Revision '+item.revision}>v{item.revision}</Badge>
    {detail && item.mode!=='PRODUCTION' && <Badge variant="outline" className="rounded px-1.5 text-xs font-normal">{item.mode==='SIMULATION'?'Simulation':item.mode==='PILOT'?'Pilot':item.mode}</Badge>}
  </span>;
}
function ActivityPage({center}:{center:Center}) {
  const {query,setQuery}=center;

  // A pending submission gets read-only checks while the operator is here.
  // Stop polling at the reconciliation deadline. Never resubmit.
  const pendingUntil=Math.min(...[...center.groups.values()].flatMap(([item])=>{
    const deadline=Date.parse(item.time)+600000;
    return item.event==='Sending' && deadline>Date.now()?[deadline]:[];
  }));
  useEffect(()=>{
    if(!Number.isFinite(pendingUntil) || center.busy)return;
    const timer=window.setTimeout(()=>center.refreshActivity(),Math.min(60000,Math.max(0,pendingUntil-Date.now())+100));
    return ()=>window.clearTimeout(timer);
  },[pendingUntil,center.snapshot,center.busy]);
  const entries=[...center.groups.values()].filter(([item])=>[item.name,item.attempt,item.recipient,item.month,monthLabel(item.month)].some(value=>value?.toLowerCase().includes(query.trim().toLowerCase()))).filter(([item])=>
    (center.outcomeFilter==='unresolved'?unresolved.has(item.event):!center.outcomeFilter||outcomeLabel(item)===center.outcomeFilter));
  const history=center.details.Activity ? entries.find(([item])=>item.attempt===center.attemptId) : undefined;
  const entry=history?.[0];
  const outcomes=[...new Set([...center.groups.values()].map(([item])=>outcomeLabel(item)))].sort();
  const resetFocus=()=>{setQuery('');center.setOutcomeFilter('');};
  return <section data-section="activity" className="work register" aria-busy={Boolean(center.busy)} data-detail={center.details.Activity && Boolean(entry)}>
    <section className="list data-panel" aria-labelledby="activity-title"><h1 id="activity-title">Activity</h1>
      <div className="filters activity-filters">
        <SearchField id="activity-search" label="Search activity" value={query} open={()=>{if(entries.length) center.pickAttempt(entries[0][0].attempt,true);}} change={setQuery} disabled={Boolean(center.busy)}/>
        <Label className="sr-only" htmlFor="outcome-filter">Filter by outcome</Label><FilterSelect id="outcome-filter" value={center.outcomeFilter}
          disabled={Boolean(center.busy)} onChange={event=>center.setOutcomeFilter(event.target.value)}>
          <NativeSelectOption value="">All outcomes</NativeSelectOption><NativeSelectOption value="unresolved">Needs verification</NativeSelectOption>{outcomes.map(outcome=><NativeSelectOption key={outcome}>{outcome}</NativeSelectOption>)}</FilterSelect>
        <Button variant="outline" size="icon" className="refresh-activity" title="Refresh activity" aria-label="Refresh activity" disabled={Boolean(center.busy)} onClick={()=>void center.refreshActivity()}><RefreshCw className={center.busy==='load'?'animate-spin motion-reduce:animate-none':''}/></Button>
      </div>
      {entries.length ? <Table><TableHeader className="bg-muted"><TableRow><TableHead scope="col">Report</TableHead>
        <TableHead scope="col">Outcome</TableHead><TableHead scope="col">Time (WIB)</TableHead></TableRow></TableHeader>
        <TableBody>{entries.map(([item])=><TableRow key={item.attempt} data-state={entry===item?'selected':undefined}>
          <TableCell><Button variant="ghost" className="row-link block h-auto whitespace-normal rounded-none p-0 hover:bg-transparent" type="button" aria-pressed={entry===item} disabled={Boolean(center.busy)}
            onClick={()=>center.pickAttempt(item.attempt)}>{item.name}{center.notes.has(item.attempt) && <span className="text-amber-800">Unsaved note</span>}<ActivityIdentity item={item}/></Button></TableCell>
          <TableCell><Status tone={toneFor(item)}>{outcomeLabel(item)}</Status></TableCell>
          <TableCell><time dateTime={item.time}>{timestamp(item.time).replace(/ WIB$/, '')}<span className="md:sr-only"> WIB</span></time></TableCell>
        </TableRow>)}</TableBody></Table>:<Empty text={center.groups.size?'No attempts match these filters.':'No distribution activity yet.'}>
          {Boolean(query || center.outcomeFilter) && <Button variant="ghost" onClick={resetFocus}>Clear filters</Button>}
        </Empty>}
    </section>
    <aside className="detail inspector" key={entry?.attempt}>{entry && <>
      <Button className="float-right min-h-11 min-[1051px]:hidden" size="sm" variant="ghost" disabled={Boolean(center.busy)} onClick={()=>void center.refreshActivity()}><RefreshCw/>Refresh</Button>
      <Button className="float-right max-[1050px]:hidden" size="icon" variant="ghost" aria-label="Close attempt" title="Close attempt" disabled={Boolean(center.busy)} onClick={()=>void center.back('Activity')}><X/></Button>
      <h2 id="attempt-title" tabIndex={-1}>Attempt details</h2>
      <ItemGroup className="clear-both gap-5 pt-2">
        <Item role="listitem" className="border-0 p-0">
          <ItemContent className="min-w-0 gap-1.5">
            <ItemTitle className="text-base wrap-anywhere">{entry.name}</ItemTitle>
            <ActivityIdentity item={entry} detail/>
            <ItemDescription className="line-clamp-none text-left text-xs wrap-anywhere">Attempt {entry.attempt}</ItemDescription>
          </ItemContent>
        </Item>
        <Item role="listitem" className="border-0 p-0">
          <ItemContent className="min-w-0">
            <ItemDescription className="text-xs">{recipientLabel(entry.mode)}</ItemDescription>
            <ItemTitle className="wrap-anywhere select-text">{entry.recipient || 'Not recorded'}</ItemTitle>
          </ItemContent>
        </Item>
      </ItemGroup>
      <ol className="timeline" aria-label="Attempt history">{[...(history || [])].reverse().map((item,index)=><li key={item.time+item.event+index}>
        <Item className="justify-between gap-2 border-0 p-0">
          <Badge variant="secondary" data-outcome={toneFor(item)} className="rounded whitespace-normal">{outcomeLabel(item)}</Badge>
          <time className="meta" dateTime={item.time}>{timestamp(item.time)}</time>
        </Item>
      </li>)}</ol>
      {entry.event==='Submitted' && <p className="meta">Submitted to the mail service. Inbox delivery is unverified.</p>}
      {entry.attachment && <p className="meta wrap-anywhere">Attachment · {entry.attachment}</p>}
      {entry.actualTo && <p className="meta wrap-anywhere">Gmail To · {entry.actualTo.join(', ') || 'None recorded'}</p>}
      {entry.cc?.length ? <p className="meta wrap-anywhere">Cc · {entry.cc.join(', ')}</p> : null}
      {entry.bcc?.length ? <p className="meta wrap-anywhere">Bcc · {entry.bcc.join(', ')}</p> : null}
      {entry.gmailReference && entry.event==='Confirmed sent' && <p className="meta">Verified in Gmail Sent. Recipient delivery is unverified.</p>}
      {gmailPending.has(entry.event) && <>
        {entry.gmailIssue && <Notice tone="blocked">{entry.gmailIssue}</Notice>}
        {entry.direct ? <Notice>Report Center checks Gmail Sent automatically. Verify this attempt before sending again.</Notice> :
          <Notice>Send from Gmail and keep reference <strong className="select-all">{entry.gmailReference}</strong> in the email body. Report Center checks Gmail Sent automatically.</Notice>}
        <div className="flex flex-wrap gap-2">
          {!entry.direct && center.snapshot.gmailUrl && <Button asChild><a href={center.snapshot.gmailUrl}
            target="_blank" rel="noreferrer">Open in Gmail</a></Button>}
          <Button variant="outline" disabled={Boolean(center.busy)||!center.snapshot.gmailUrl}
            onClick={()=>center.verifyGmail(entry)}>Verify in Gmail Sent</Button>
        </div>
      </>}
      {entry.archive?.status==='saved' && /^[\w-]+$/.test(entry.archive.fileId || '') &&
        <Button asChild variant="outline"><a href={'https://drive.google.com/file/d/'+entry.archive.fileId+'/view'}
          target="_blank" rel="noreferrer">Open final PDF</a></Button>}
      {entry.archive && entry.archive.status!=='saved' &&
        <Button variant="outline" disabled={Boolean(center.busy)} onClick={()=>center.retryArchive(entry)}>Save final PDF</Button>}
      {entry.mode==='SIMULATION' && entry.event==='Confirmed sent' && <Notice tone="blocked">Original outcome: Confirmed sent. SIMULATION cannot send email.</Notice>}
      {entry.event==='Sending' && !belongsToAttempt(entry) && <Notice>Submission in progress. Do not retry. Activity checks automatically for up to 10 minutes.</Notice>}
      {belongsToAttempt(entry) && <Reconciliation key={entry.attempt+entry.event} center={center} entry={entry}/>}

    </>}</aside>
  </section>;
}
function App(){
  const center=useCenter();
  const mobile=useIsMobile();
  const [compact,setCompact]=useState(()=>matchMedia('(max-width:1050px)').matches);
  useEffect(()=>{
    const media=matchMedia('(max-width:1050px)');
    const sync=()=>setCompact(media.matches);
    media.addEventListener('change',sync);
    return ()=>media.removeEventListener('change',sync);
  },[]);
  const keep=useRef<HTMLButtonElement|null>(null);
  const editorOrigin=useRef<HTMLElement|null>(null);
  const discardOrigin=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    const track=(event:FocusEvent)=>{
      if(event.target instanceof HTMLElement && event.target.matches('.email-edit input,.email-edit textarea,.mapping-form input,#eligible')) editorOrigin.current=event.target;
    };
    document.addEventListener('focusin',track);
    return ()=>document.removeEventListener('focusin',track);
  },[]);
  if(!center.loaded && !center.loadError)return <Startup/>;
  return <>
    <a className="skip" href="#main-content">Skip to content</a>
    <WorkspaceShell panel={center.panel} mode={center.snapshot.mode} loaded={center.loaded} busy={Boolean(center.busy)}
      context={(mobile || (compact && center.panel!=='Reports')) && center.loaded && center.details[center.panel] ?
        <Button variant="ghost" disabled={Boolean(center.busy)} className="h-11 min-w-0 gap-1 px-1 text-xs" onClick={()=>void center.back(center.panel)}><ArrowLeft/>{center.panel==='Reports'?'Review queue':center.panel}</Button> :
        !mobile && center.loaded && center.panel==='Reports' && center.report &&
        (center.visible.includes(center.report)||center.emailDirty) ? <RecordHeader center={center} report={center.report}/> : undefined}
      navigate={center.navigate} queue={!mobile && <ReportQueue center={center}/>}>
        {center.notice && <Alert role={center.notice.error?'alert':'status'} variant={center.notice.error?'destructive':'default'} className="operation-result rounded-none border-0">
          <AlertDescription className="text-inherit">{center.notice.text}</AlertDescription>
          <Button variant="ghost" size="icon" aria-label="Dismiss message" onClick={()=>center.setNotice(null)}><X/></Button>
        </Alert>}
        {center.loadError && <div className="load-failure"><Notice tone="blocked" live>{center.loadError}</Notice>
          {/access denied/i.test(center.loadError) && <p>Open the deployment with your authorized Workspace account.</p>}
          <Button variant="outline" disabled={Boolean(center.busy)} onClick={center.refresh}>Retry loading</Button></div>}
        {center.loaded && center.busy==='load' && <Progress label="Refreshing workspace"/>}
        {!center.loaded ? null :
          center.panel==='Reports' ? <Reports center={center} mobile={mobile}/> :
          center.panel==='Customers' ? <Customers center={center}/> : <ActivityPage center={center}/>}

    </WorkspaceShell>
    <Dialog open={Boolean(center.discard)} onOpenChange={open=>{if(!open)center.settleDiscard(false);}}>
      <DialogContent showCloseButton={false} onOpenAutoFocus={event=>{
        event.preventDefault();discardOrigin.current=document.activeElement as HTMLElement | null;keep.current?.focus();
      }} onCloseAutoFocus={event=>{event.preventDefault();const editor=editorOrigin.current?.isConnected && editorOrigin.current.getClientRects().length ? editorOrigin.current : null;
        (editor || discardOrigin.current)?.focus();}}>
        <DialogHeader><DialogTitle>{center.discard}</DialogTitle>
          <DialogDescription>Keep editing to return to your changes, or discard them to leave.</DialogDescription></DialogHeader>
        <DialogFooter><Button ref={keep} variant="outline" onClick={()=>center.settleDiscard(false)}>Keep editing</Button>
          <Button onClick={()=>center.settleDiscard(true)}>Discard changes</Button></DialogFooter>
      </DialogContent>
    </Dialog>

  </>;
}

createRoot(document.getElementById('root')!).render(<App/>);
