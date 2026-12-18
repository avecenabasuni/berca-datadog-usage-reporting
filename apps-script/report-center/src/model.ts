import type { Attempt, Customer, Email, Mapping, Mode, Report } from './rpc';
export const finished = new Set(['Simulated','Submitted','Confirmed sent']);
export const gmailPending = new Set(['Gmail send pending','Gmail submitted','Gmail send unconfirmed','Gmail draft pending','Gmail draft','Gmail draft unconfirmed','Gmail verification required']);
export const unresolved = new Set(['Sending','Unconfirmed',...gmailPending]);
export const canSubmit = (mode:Mode) => mode==='SIMULATION' || canConfirmSent(mode);
export const canConfirmSent = (mode:Mode) => mode==='PILOT' || mode==='PRODUCTION';
export const staleError = /invalid preview|expired|export again|slides changed|preview pdf changed|current report revision|private preview folder|access denied/i;
export const errorMessage = (error:unknown) => error instanceof Error ? error.message : 'The request could not be completed.';
export const mappingFor = (customer?:Customer):Mapping => ({ pic:customer?.pic || '',email:customer?.email || '',
  enabled:customer?.enabled===true,shortName:customer?.shortName || '' });
export const sameMapping = (a:Mapping,b:Mapping) => a.pic===b.pic && a.email===b.email && a.enabled===b.enabled && a.shortName===b.shortName;
export const keyFor = (report:Report) => JSON.stringify([report.scope,report.month,report.deckId,report.revision]);
export const billingBlocks = (report:Report) => [...report.quality.blocks,
  ...(report.mappingReady ? [] : ['Assign a Sales PIC and enable distribution in Customers.'])];
type Outcome = Pick<Attempt,'mode'|'event'|'gmailReference'>;
const gmailLabels:Record<string,string> = {'Gmail send pending':'Sending','Gmail submitted':'Submitted','Gmail send unconfirmed':'Verification required','Gmail draft':'Draft created','Gmail draft pending':'Pending verification',
  'Gmail draft unconfirmed':'Pending verification','Gmail verification required':'Verification required'};
export const outcomeLabel = (item:Outcome) => {
  if (item.mode==='SIMULATION' && item.event==='Confirmed sent') return 'Inconsistent historical record';
  if (item.gmailReference && item.event==='Confirmed sent') return 'Sent';
  return gmailLabels[item.event] || item.event;
};
export function toneFor(item:Outcome) {
  const label = outcomeLabel(item);
  if (['Simulated','Confirmed sent','Confirmed not sent','Sent'].includes(label)) return 'success';
  if (['Failed','Inconsistent historical record'].includes(label)) return 'blocked';
  return (unresolved.has(item.event) || ['Submitted','Check Activity','Already reserved or completed'].includes(label)) ? 'warning' : 'neutral';
}
export function belongsToAttempt(entry:Attempt) {
  return entry.event==='Unconfirmed' || (entry.event==='Sending' && Date.now() - Date.parse(entry.time)>600000);
}
export function safeLink(value:string, type:'pdf'|'slides'|'gmail') {
  try {
    const url = new URL(value);
    if (type==='gmail') {
      const account=url.searchParams.get('authuser') || '';
      return url.origin==='https://mail.google.com' && url.pathname==='/mail/' && url.hash==='#drafts' &&
        !url.username && !url.password && [...url.searchParams].length===1 && /^[^\s@]+@[^\s@]+$/.test(account) ? url.href : '';
    }
    const pdf = type === 'pdf';
    const pattern = pdf ? /^\/file\/d\/[\w-]+\/view\/?$/ : /^\/presentation\/d\/[\w-]+\/edit\/?$/;
    if (url.origin !== (pdf?'https://drive.google.com':'https://docs.google.com') ||
        url.username || url.password || url.search || url.hash || !pattern.test(url.pathname)) return '';
    return url.href;
  } catch { return ''; }
}
const monthDate = new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
export const monthLabel = (month:string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? monthDate.format(new Date(month+'-01T00:00:00Z')) : month;
const wib = new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});
export const timestamp = (date:string) => Number.isFinite(Date.parse(date)) ? wib.format(new Date(date))+' WIB' : 'Unknown time';
export function checkEmail({subject,body,html}:Email) {
  if (!subject.trim() || subject.length>180 || /[\r\n]/.test(subject)) return { field:'subject',text:'Enter a subject of up to 180 characters.' };
  if (!body.trim() || body.length>8000) return { field:'body',text:'Enter a message of up to 8,000 characters.' };
  if (html && html.length>12000) return { field:'body',text:'Shorten the formatted message.' };
  const link = /https?:\/\/|(?:docs|drive)\.google\.com\b/i;
  if (link.test(subject) || link.test(body)) return { field:link.test(subject)?'subject':'body',text:'Remove links from the email.' };
  return null;
}
