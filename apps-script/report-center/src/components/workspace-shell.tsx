import { Badge } from '@/components/ui/badge';
import type { CSSProperties, ReactNode } from 'react';
import { Files, History, LockKeyhole, Users } from 'lucide-react';
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Sidebar, SidebarContent, SidebarGroup, SidebarHeader, SidebarInset, SidebarMenu,
  SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar } from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';
import type { Panel } from '../use-center';
import berca from '../berca-288.png?inline';

const sections = [{title:'Reports',icon:Files},{title:'Customers',icon:Users},{title:'Activity',icon:History}] as const;

type Props = {
  panel: Panel;
  mode: string;
  loaded: boolean;
  busy: boolean;
  navigate: (panel:Panel)=>Promise<boolean>;
  context?: ReactNode;
  queue: ReactNode;
  children: ReactNode;
};

// Adapted from shadcn/ui sidebar-07. Workspace identity is fixed by Apps Script.
export function WorkspaceShell(props:Props) {
  const width='288px';
  return <SidebarProvider style={{'--sidebar-width':width} as CSSProperties}>
    <WorkspaceLayout {...props}/>
  </SidebarProvider>;
}

function WorkspaceLayout({panel,mode,loaded,busy,navigate,context,queue,children}:Props) {
  const {isMobile,setOpenMobile,open}=useSidebar();
  const modeLabel=mode==='SIMULATION'?'Simulation':mode==='PILOT'?'Pilot · Operator only':
    mode==='PRODUCTION'?'Production':'Distribution disabled';
  async function select(next:Panel) {
    if(isMobile)setOpenMobile(false);
    if(await navigate(next))window.scrollTo(0,0);
  }
  return <>
    {loaded && <Sidebar collapsible="icon">
      <SidebarHeader className="relative h-16 justify-center">
        <div className="flex items-center gap-3 px-2 group-data-[collapsible=icon]:px-0">
          <img src={berca} alt="Berca" width={40} height={40} className="size-10 shrink-0 group-data-[collapsible=icon]:hidden"/>
          <div className="grid text-sm leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-base font-semibold tracking-tight">Report Center</span>

          </div>
        </div>
        {!isMobile && <SidebarTrigger className="size-8 absolute right-2" aria-expanded={open} title={open ? "Collapse sidebar" : "Expand sidebar"}/>}
      </SidebarHeader>
      <SidebarContent className="gap-3">
        <SidebarGroup className="py-0">
          <nav aria-label="Workspace">
            <SidebarMenu>
              {sections.map(({title,icon:Icon})=><SidebarMenuItem key={title}>
                <SidebarMenuButton tooltip={title} aria-label={title} isActive={panel===title}
                  aria-current={panel===title?'page':undefined} disabled={busy} onClick={()=>void select(title)}
                  className="h-11 md:h-9 data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-foreground data-[active=true]:font-semibold">
                  <Icon aria-hidden="true"/><span>{title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>)}
            </SidebarMenu>
          </nav>
        </SidebarGroup>
        {panel==='Reports' && queue && open && !isMobile && <section aria-label="Review queue" className="flex min-h-0 flex-1 flex-col border-t">{queue}</section>}
      </SidebarContent>
      {(isMobile || open) && <footer className="shrink-0 border-t px-4 py-3 text-xs text-muted-foreground">
        Built by <span className="font-medium text-foreground">Avecena Basuni</span>
      </footer>}
    </Sidebar>}
    <SidebarInset id="main-content" tabIndex={-1} className="min-w-0 pb-[env(safe-area-inset-bottom)]">
      <header className="workspace-header sticky top-0 z-10 flex min-h-14 shrink-0 items-center gap-2 border-b bg-background px-3 md:px-5">
        {loaded && isMobile && <><SidebarTrigger className="-ml-1 size-11 md:size-8"/>
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4"/></>}
        {context ?? <Breadcrumb>
          <BreadcrumbList className="flex-nowrap">
            {loaded && <><BreadcrumbItem className="hidden sm:flex">Datadog</BreadcrumbItem>
            <BreadcrumbSeparator className="hidden sm:block"/></>}
            <BreadcrumbItem><BreadcrumbPage>{loaded?panel:'Report Center'}</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>}
        {loaded && <Badge variant="secondary" className="ml-auto h-auto inline-flex shrink-0 items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 data-[mode=PRODUCTION]:text-destructive"
          data-mode={mode}><LockKeyhole className="size-3.5" aria-hidden="true"/>{modeLabel}</Badge>}

      </header>
      {children}
    </SidebarInset>
  </>;
}
