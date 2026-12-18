export type Mode = 'SIMULATION' | 'PILOT' | 'PRODUCTION' | 'DISABLED';
export type Mapping = { pic: string; email: string; enabled: boolean; shortName: string };
export type Customer = Omit<Mapping,'shortName'> & { scope: string; name: string; shortName?: string };
export type Archive = {status:'pending'|'saved'|'failed'; fileId?:string};
export type Attempt = { time:string; attempt:string; month:string; revision:number; event:string; name:string; mode:Mode;
  recipient?:string; direct?:boolean; archive?:Archive; gmailReference?:string; actualTo?:string[]; cc?:string[]; bcc?:string[];
  gmailIssue?:string; attachment?:string };
export type Report = { scope:string; name:string; month:string; revision:number; deckId:string; slides:string;
  quality:{ blocks:string[]; warnings:string[] }; distribution:Attempt[]; mappingReady:boolean };
export type Snapshot = { reports:Report[]; customers:Customer[]; activity:Attempt[]; mode:Mode; gmailUrl?:string };
export type Email = { subject:string; body:string; html?:string };
export type EmailDraft = Email & {recipient:string; mappedRecipient:string};
export type SlideManifest = {key:string; count:number; revision:number};
export type Routing = Record<'to'|'cc'|'bcc',string[]>;
export type Preview = Email & { token:string; filename:string; pdfUrl:string; recipient:string; mappedRecipient:string;
  reference:string; sender?:string; savedRouting?:Routing|null; sha256?:string; inlineAvailable?:boolean; simulationAfter?:string };
export type RuntimeAssets = { version:string; main:string; worker:string };
type Rpc = {
  loadReportCenter: () => Snapshot;
  getReportCenterSlideManifest: (scope:string, month:string, deckId:string, includeFirst?:boolean) => SlideManifest;
  createReportCenterPreview: (scope:string, month:string, deckId:string, sourceKey:string, simulationAfter?:string) => Preview;
  readReportCenterPreview: (token:string) => string;
  loadReportCenterPdfRuntime: () => RuntimeAssets;
  approveReportCenterPreview: (token:string, subject:string, body:string, reviewedRecipient:string, simulatedRouting?:Routing|null, html?:string) => { attempt:string; event:string; archive?:Archive };
  sendReportCenterEmail: (token:string, subject:string, body:string, reviewedRecipient:string, routing:Routing, saveDefaults:boolean, html?:string) => { attempt:string; event:string; archive?:Archive; defaultsSaved?:boolean; direct?:boolean };
  verifyReportCenterGmailDelivery: (attempt:string) => { verified:boolean; archive?:Archive; busy?:boolean; issue?:string };
  reconcileReportCenterGmail: () => { checked:number; busy?:boolean };
  retryReportCenterArchive: (attempt:string) => Archive;
  saveReportCenterCustomer: (scope:string, mapping:Mapping) => boolean;
  reconcileReportCenterAttempt: (attempt:string, sent:boolean, evidence:string) => boolean;
};
type Failure = { message?:string };
type Runner = {
  withSuccessHandler(callback: (result:unknown)=>void):Runner;
  withFailureHandler(callback: (error:Failure)=>void):Runner;
} & { [K in keyof Rpc]?: (...args:Parameters<Rpc[K]>)=>void };
declare global { interface Window { google?: { script?:{ run?:Runner } } } }

export function rpc<K extends keyof Rpc>(method: K, ...args:Parameters<Rpc[K]>):Promise<ReturnType<Rpc[K]>> {
  return new Promise((resolve,reject) => {
    const bridge = window.google?.script?.run;
    if (!bridge) { reject(new Error('The Apps Script connection is unavailable.')); return; }
    const deadline=window.setTimeout(()=>reject(new Error('The server response could not be confirmed.')),90000);
    const fail=(error?:Failure)=>{
      clearTimeout(deadline);reject(new Error(error?.message || 'The request could not be completed.'));
    };
    try {
      const runner = bridge.withSuccessHandler(value=>{
        clearTimeout(deadline);resolve(value as ReturnType<Rpc[K]>);
      }).withFailureHandler(fail);
      // Calling on the runner preserves the Apps Script proxy receiver.
      const invoke = runner[method] as ((...values:Parameters<Rpc[K]>)=>void) | undefined;
      if (typeof invoke !== 'function') {
        fail({message:`Server function ${method} is unavailable. Deploy matching Report Center HTML and Apps Script files.`});
        return;
      }
      Reflect.apply(invoke,runner,args);
    } catch (error) { fail(error instanceof Error?error:undefined); }
  });
}
