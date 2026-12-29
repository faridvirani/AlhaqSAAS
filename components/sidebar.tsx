"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import {
  CalendarDays,
  CalendarRange,
  CalendarClock,
  BookOpen,
  ChevronDown,
  ClipboardList,
  ClipboardCheck,
  Link2,
  ListChecks,
  LayoutDashboard,
  Menu,
  Network,
  Settings,
  Users,
  FileBarChart,
  FolderKanban,
  UserRound,
  LogOut,
  X,
  School,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useEffect, useState } from "react";
import { auth } from "@/lib/firebase";
import { requestPrivateStorageMigration } from "@/lib/secure-storage";
import { subscribeCurrentPerson } from "@/lib/realtime-data";
import {Person} from "@/lib/data";
import {canAccessPath, hasAcademicAccess, hasEventAccess, hasPortfolioAccess, useCurrentPerson} from "@/lib/use-current-person";
import { Brand } from "./brand";
import { RoleResponsibilityDialog } from "./role-responsibility-dialog";
import {portfolioSections} from "@/lib/portfolio-sections";
const mainNav = [
  ["Dashboard", "/dashboard", LayoutDashboard],
  ["Calendar", "/calendar", CalendarDays],
  ["People & Roles", "/people", Users],
] as const;
const endNav = [
  ["Settings", "/settings", Settings],
] as const;
const eventNav = [
  ["All Events", "/events", CalendarRange],
  ["My Events", "/my-events", ClipboardList],
  ["Reports", "/reports", FileBarChart],
] as const;
const curriculumNav = [
  ["Course Outline", "/curriculum/course-outline", BookOpen],
  ["Checklist", "/curriculum", ListChecks],
  ["Reports", "/curriculum/reports", FileBarChart],
] as const;
const timetableNav = ["Timetable", "/timetable", CalendarClock] as const;
const observationNav = [
  ["All Observations", "/observations", ClipboardCheck],
] as const;
export function Sidebar({ user, onCollapsedChange }: { user: User; onCollapsedChange?: (collapsed: boolean) => void }) {
  const path = usePathname(),
    router = useRouter(),
    [open, setOpen] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [currentPerson, setCurrentPerson] = useState<Person|null>(null),
    [eventsOpen, setEventsOpen] = useState(() =>
      path === "/events" || path.startsWith("/events/") || path === "/my-events" || path.startsWith("/reports"),
    ),
    [curriculumOpen, setCurriculumOpen] = useState(() => path.startsWith("/curriculum")),
    [observationsOpen, setObservationsOpen] = useState(() => path.startsWith("/observations")),
    [portfolioOpen, setPortfolioOpen] = useState(() => path.startsWith("/portfolio")),
    [structureOpen, setStructureOpen] = useState(() => path==="/important-links"||path==="/policy"),
    [academicMenuOpen, setAcademicMenuOpen] = useState(false),
    [portfolioMenuOpen, setPortfolioMenuOpen] = useState(false),
    [selectedRole, setSelectedRole] = useState("");
  useEffect(
    () =>
      subscribeCurrentPerson(user.uid, setCurrentPerson),
    [user.uid],
  );
  useEffect(() => {
    if (!currentPerson?.lead) return;
    void requestPrivateStorageMigration(user.uid).catch((error) => {
      console.error("Private photo migration failed.", error);
    });
  }, [currentPerson?.lead, user.uid]);
  async function logout() {
    if (auth) await signOut(auth);
    router.replace("/login");
  }
  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    onCollapsedChange?.(next);
    if (next) {
      setEventsOpen(false);
      setObservationsOpen(false);
      setCurriculumOpen(false);
      setPortfolioOpen(false);
      setStructureOpen(false);
    }
  }
  useEffect(() => {
    setAcademicMenuOpen(false);
    setPortfolioMenuOpen(false);
  }, [path]);
  const lead=Boolean(currentPerson?.lead),position=currentPerson?.position||"",academicAccess=hasAcademicAccess(currentPerson),eventAccess=hasEventAccess(currentPerson),calendarAccess=Boolean(currentPerson),
    visiblePortfolioSections=portfolioSections.filter(item=>hasPortfolioAccess(currentPerson,item.slug)),
    allowedNav = mainNav.filter(([label]) => (label !== "People & Roles" || lead) && (label !== "Calendar" || calendarAccess)),
    roleTone = (role: string) =>
      position === role ? "bg-primary/30 text-white" : "text-blue-100";
  return (
    <>
      <button
        onClick={() => setCollapsed(false)}
        className={`fixed left-4 top-4 z-40 h-11 w-11 place-items-center rounded-xl border border-white/10 bg-navy text-white shadow-xl ring-1 ring-slate-900/10 transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-primary/40 ${collapsed ? "grid" : "hidden lg:hidden"}`}
        aria-label="Open sidebar"
        title="Open sidebar"
      >
        <PanelLeftOpen size={20} />
      </button>
      {open && (
        <button
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        data-collapsed={collapsed}
        className={`fixed inset-y-0 left-0 z-50 flex flex-col overflow-visible bg-navy p-4 transition-all lg:translate-x-0 ${collapsed ? "lg:w-[5.5rem]" : "w-64"} ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex items-center justify-between">
          <div className={collapsed ? "lg:hidden" : ""}><Brand light /></div>
          {collapsed && <img src="/alhaq-logo.png" alt="Al-Haq REC" className="hidden h-10 w-10 object-contain lg:block" />}
          <button
            onClick={() => setOpen(false)}
            className="text-white lg:hidden"
          >
            <X />
          </button>
          <button
            onClick={toggleSidebar}
            className="absolute right-[-14px] top-7 z-10 hidden h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:bg-blue-50 hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary/40 lg:grid"
            aria-label={collapsed ? "Open sidebar" : "Close sidebar"}
            title={collapsed ? "Open sidebar" : "Close sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
        <nav className={`scrollbar-none mt-8 flex-1 space-y-1 overflow-y-auto pr-1 ${collapsed ? "lg:mt-6 lg:px-0 lg:[&_span]:hidden lg:[&_svg:last-child]:hidden" : ""}`}>
          {allowedNav.map(([label, href, Icon]) => {
            const active = path === href;
            return (
              <Link
                key={href}
                onClick={() => setOpen(false)}
                href={href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${collapsed ? "lg:justify-center lg:px-0" : ""} ${active ? "bg-primary text-white" : "text-blue-100 hover:bg-white/10"}`}
              >
                <Icon size={17} />
                <span>{label}</span>
              </Link>
            );
          })}
          {eventAccess&&<div className="py-1">
            <button
              type="button"
              onClick={() => setEventsOpen((value) => !value)}
              aria-expanded={eventsOpen}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${collapsed ? "lg:justify-center lg:px-0" : ""} ${path === "/events" || path.startsWith("/events/") || path === "/my-events" || path.startsWith("/reports") ? "bg-white/10 text-white" : "text-blue-100 hover:bg-white/10"}`}
            >
              <CalendarRange size={17} />
              <span className={`flex-1 text-left ${collapsed ? "lg:hidden" : ""}`}>Events</span>
              <ChevronDown size={15} className={`transition-transform ${eventsOpen ? "rotate-180" : ""}`}/>
            </button>
            {eventsOpen&&<div className="ml-7 mt-1 space-y-1 border-l border-white/10 pl-2">{eventNav.map(([label,href,Icon])=>{const active=path===href||(href==="/events"&&path.startsWith("/events/")&&!path.includes("public"));return <Link key={href} href={href} onClick={()=>setOpen(false)} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs transition ${active?"bg-primary text-white":"text-blue-100 hover:bg-white/10"}`}><Icon size={15}/><span>{label}</span></Link>})}</div>}
          </div>}
          {academicAccess&&<div className="mt-3 border-t border-white/10 px-3 pb-1 pt-3">
            <p className={`text-[10px] font-bold uppercase tracking-[0.18em] text-blue-300 ${collapsed ? "hidden" : ""}`}>Academic</p>
          </div>}
          {academicAccess&&<div className="py-1">
            <button type="button" onClick={()=>setObservationsOpen(value=>!value)} aria-expanded={observationsOpen} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${collapsed ? "lg:justify-center lg:px-0" : ""} ${path.startsWith("/observations")?"bg-white/10 text-white":"text-blue-100 hover:bg-white/10"}`}><ClipboardCheck size={17}/><span className={`flex-1 text-left ${collapsed ? "lg:hidden" : ""}`}>Observations</span><ChevronDown size={15} className={`transition-transform ${observationsOpen?"rotate-180":""}`}/></button>
            {observationsOpen&&<div className="ml-7 mt-1 space-y-1 border-l border-white/10 pl-2">{observationNav.map(([label,href,Icon])=><Link key={href} href={href} onClick={()=>setOpen(false)} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs transition ${path===href?"bg-primary text-white":"text-blue-100 hover:bg-white/10"}`}><Icon size={15}/><span>{label}</span></Link>)}</div>}
          </div>}
          {academicAccess&&<div className="py-1">
            <button type="button" onClick={()=>setCurriculumOpen(value=>!value)} aria-expanded={curriculumOpen} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${collapsed ? "lg:justify-center lg:px-0" : ""} ${path.startsWith("/curriculum")?"bg-white/10 text-white":"text-blue-100 hover:bg-white/10"}`}><ListChecks size={17}/><span className={`flex-1 text-left ${collapsed ? "lg:hidden" : ""}`}>Curriculum</span><ChevronDown size={15} className={`transition-transform ${curriculumOpen?"rotate-180":""}`}/></button>
            {curriculumOpen&&<div className="ml-7 mt-1 space-y-1 border-l border-white/10 pl-2">{curriculumNav.map(([label,href,Icon])=><Link key={href} href={href} onClick={()=>setOpen(false)} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs transition ${path===href?"bg-primary text-white":"text-blue-100 hover:bg-white/10"}`}><Icon size={15}/><span>{label}</span></Link>)}</div>}
          </div>}
          {academicAccess&&<Link href="/teachers" onClick={()=>setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${collapsed ? "lg:justify-center lg:px-0" : ""} ${path==="/teachers"?"bg-white/10 text-white":"text-blue-100 hover:bg-white/10"}`}><UserRound size={17}/><span className={collapsed ? "lg:hidden" : ""}>Teacher</span></Link>}
          {academicAccess&&<Link href={timetableNav[1]} onClick={()=>setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${collapsed ? "lg:justify-center lg:px-0" : ""} ${path===timetableNav[1]?"bg-white/10 text-white":"text-blue-100 hover:bg-white/10"}`}><CalendarClock size={17}/><span className={collapsed ? "lg:hidden" : ""}>Timetable</span></Link>}
          {visiblePortfolioSections.length>0&&<div className="mt-3 border-t border-white/10 pt-3">
            <button type="button" onClick={()=>setPortfolioOpen(value=>!value)} aria-expanded={portfolioOpen} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${collapsed ? "lg:justify-center lg:px-0" : ""} ${path.startsWith("/portfolio")?"bg-white/10 text-white":"text-blue-100 hover:bg-white/10"}`}><FolderKanban size={17}/><span className={`flex-1 text-left ${collapsed ? "lg:hidden" : ""}`}>Portfolio</span><ChevronDown size={15} className={`transition-transform ${portfolioOpen?"rotate-180":""}`}/></button>
            {portfolioOpen&&<div className="ml-7 mt-1 space-y-1 border-l border-white/10 pl-2">{visiblePortfolioSections.map(item=><Link key={item.slug} href={`/portfolio/${item.slug}`} onClick={()=>setOpen(false)} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs transition ${path===`/portfolio/${item.slug}`?"bg-primary text-white":"text-blue-100 hover:bg-white/10"}`}><FolderKanban size={14}/>{item.title}</Link>)}</div>}
          </div>}
          <div className="mt-3 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setStructureOpen((value) => !value)}
              aria-expanded={structureOpen}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${collapsed ? "lg:justify-center lg:px-0" : ""} ${path==="/important-links"?"bg-white/10 text-white":"text-blue-100 hover:bg-white/10"}`}
            >
              <Network size={17} />
              <span className={`flex-1 text-left ${collapsed ? "lg:hidden" : ""}`}>REC Structure</span>
              <ChevronDown
                size={15}
                className={`transition-transform ${structureOpen ? "rotate-180" : ""}`}
              />
            </button>
            {structureOpen && (
              <div className="mx-3 mb-2 mt-1 text-[11px]">
                <div className="mb-2 space-y-1 border-b border-blue-300/20 pb-2">
                  <Link href="/important-links" onClick={()=>setOpen(false)} className={`flex items-center gap-2 rounded-md px-2 py-2 font-semibold ${path==="/important-links"?"bg-primary text-white":"text-blue-100 hover:bg-white/10"}`}><Link2 size={14}/>REC Resources</Link>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRole("Chairperson")}
                  className={`w-full rounded-md px-2 py-1.5 text-left font-semibold hover:bg-white/10 ${roleTone("Chairperson")}`}
                >
                  Chairperson
                </button>
                <div className="ml-2 border-l border-blue-300/30 pl-2">
                  <div className="mt-2">
                    <p className="font-bold uppercase tracking-wide text-blue-300">
                      Secretariat
                    </p>
                    <div className="mt-1 space-y-0.5 border-l border-blue-300/30 pl-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRole("Honorary Secretary")}
                        title="Honorary Secretary"
                        className={`w-full rounded px-2 py-1 text-left hover:bg-white/10 ${roleTone("Honorary Secretary")}`}
                      >
                        Honorary Secretary
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedRole("Joint Honorary Secretary")
                        }
                        title="Joint Honorary Secretary"
                        className={`w-full rounded px-2 py-1 text-left hover:bg-white/10 ${roleTone("Joint Honorary Secretary")}`}
                      >
                        Joint H. Secretary
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedRole("Associate Joint Honorary Secretary")
                        }
                        title="Associate Joint Honorary Secretary"
                        className={`w-full rounded px-2 py-1 text-left hover:bg-white/10 ${roleTone("Associate Joint Honorary Secretary")}`}
                      >
                        Associate JHS
                      </button>
                    </div>
                  </div>
                  <div className="mt-2">
                    <p className="font-bold uppercase tracking-wide text-blue-300">
                      Academic / REC Operations
                    </p>
                    <div className="mt-1 space-y-0.5 border-l border-blue-300/30 pl-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRole("Headteacher")}
                        className={`w-full rounded px-2 py-1 text-left hover:bg-white/10 ${roleTone("Headteacher")}`}
                      >
                        Headteacher
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedRole("Assistant Headteacher")}
                        className={`w-full rounded px-2 py-1 text-left hover:bg-white/10 ${roleTone("Assistant Headteacher")}`}
                      >
                        Assistant Headteacher
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedRole("Teacher")}
                        className={`w-full rounded px-2 py-1 text-left hover:bg-white/10 ${roleTone("Teacher")}`}
                      >
                        Teacher
                      </button>
                    </div>
                  </div>
                  <div className="mt-2">
                    <p className="font-bold uppercase tracking-wide text-blue-300">
                      Finance
                    </p>
                    <div className="mt-1 border-l border-blue-300/30 pl-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRole("Finance Member")}
                        className={`w-full rounded px-2 py-1 text-left hover:bg-white/10 ${roleTone("Finance Member")}`}
                      >
                        Finance Member
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          {lead&&<div className="mt-3 space-y-1 border-t border-white/10 pt-3">{endNav.map(([label,href,Icon])=><Link key={href} href={href} onClick={()=>setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${collapsed?"lg:justify-center lg:px-0":""} ${path===href?"bg-primary text-white":"text-blue-100 hover:bg-white/10"}`}><Icon size={17}/><span>{label}</span></Link>)}</div>}
        </nav>
        <Link
          href="/profile"
          className={`mt-2 rounded-xl border border-white/10 bg-white/5 p-3 ${collapsed ? "lg:flex lg:justify-center lg:p-2" : ""}`}
        >
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-blue-100 text-primary">
              <UserRound size={16} />
            </div>
            <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
              <p className="truncate text-sm font-semibold text-white">
                {user.displayName || user.email || "Account"}
              </p>
              <p className="truncate text-[10px] text-blue-200">
                {position || (lead ? "Lead account" : "View profile")}
              </p>
            </div>
          </div>
        </Link>
        <button
          onClick={logout}
          className={`mt-2 flex items-center gap-2 px-3 py-2 text-xs text-blue-200 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
        >
          <LogOut size={14} />
          <span className={collapsed ? "lg:hidden" : ""}>Sign out</span>
        </button>
      </aside>
      {academicMenuOpen && (
        <>
          <button
            type="button"
            aria-label="Close Academic menu"
            className="fixed inset-0 z-30 bg-slate-950/20 backdrop-blur-[1px] lg:hidden"
            onClick={() => setAcademicMenuOpen(false)}
          />
          <section className="fixed bottom-[4.6rem] left-3 right-3 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:left-auto sm:w-80 lg:hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
              <div>
                <p className="text-sm font-bold text-slate-900">Academic</p>
                <p className="text-[11px] text-slate-500">Choose where you want to go</p>
              </div>
              <button
                type="button"
                onClick={() => setAcademicMenuOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full bg-white text-slate-500 shadow-sm"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid gap-1 p-2">
              {[
                ["Observations", "SFC and classroom reviews", "/observations", ClipboardCheck],
                ["Curriculum Checklist", "Class themes and topics", "/curriculum", ListChecks],
                ["Curriculum Reports", "Progress and completion reports", "/curriculum/reports", FileBarChart],
                ["Teacher", "People marked as teachers", "/teachers", UserRound],
                ["Timetable", "Class weekly schedules", "/timetable", CalendarClock],
              ].map(([label, description, href, Icon]) => (
                <Link
                  key={href as string}
                  href={href as string}
                  onClick={() => setAcademicMenuOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 transition active:scale-[.99] ${path === href || (href === "/observations" && path.startsWith("/observations")) ? "bg-blue-50 text-primary" : "text-slate-700 hover:bg-slate-50"}`}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-primary">
                    <Icon size={19} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{label as string}</span>
                    <span className="block text-[11px] text-slate-500">{description as string}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
      {portfolioMenuOpen && (
        <>
          <button
            type="button"
            aria-label="Close Portfolio menu"
            className="fixed inset-0 z-30 bg-slate-950/20 backdrop-blur-[1px] lg:hidden"
            onClick={() => setPortfolioMenuOpen(false)}
          />
          <section className="fixed bottom-[4.6rem] left-3 right-3 z-50 max-h-[70vh] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:left-auto sm:w-80 lg:hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
              <div>
                <p className="text-sm font-bold text-slate-900">Portfolio</p>
                <p className="text-[11px] text-slate-500">Open an accessible portfolio area</p>
              </div>
              <button
                type="button"
                onClick={() => setPortfolioMenuOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full bg-white text-slate-500 shadow-sm"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="scrollbar-none grid max-h-[55vh] gap-1 overflow-y-auto p-2">
              {visiblePortfolioSections.map((item) => (
                <Link
                  key={item.slug}
                  href={`/portfolio/${item.slug}`}
                  onClick={() => setPortfolioMenuOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 transition active:scale-[.99] ${path.startsWith(`/portfolio/${item.slug}`) ? "bg-blue-50 text-primary" : "text-slate-700 hover:bg-slate-50"}`}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-primary">
                    <FolderKanban size={19} />
                  </span>
                  <span className="text-sm font-bold">{item.title}</span>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-slate-200 bg-white/95 px-1 pb-[max(env(safe-area-inset-bottom),0.35rem)] pt-1 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur lg:hidden"
      >
        <Link
          href="/dashboard"
          className={`mobile-nav-item ${path === "/dashboard" ? "mobile-nav-active" : ""}`}
        >
          <LayoutDashboard size={19} />
          <span>Home</span>
        </Link>
        {calendarAccess && <Link
          href="/calendar"
          className={`mobile-nav-item ${path === "/calendar" ? "mobile-nav-active" : ""}`}
        >
          <CalendarDays size={19} />
          <span>Calendar</span>
        </Link>}
        {visiblePortfolioSections.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setAcademicMenuOpen(false);
              setPortfolioMenuOpen((value) => !value);
            }}
            aria-expanded={portfolioMenuOpen}
            className={`mobile-nav-item ${path.startsWith("/portfolio") ? "mobile-nav-active" : ""}`}
          >
            <FolderKanban size={19} />
            <span>Portfolio</span>
          </button>
        )}
        {academicAccess && (
          <button
            type="button"
            onClick={() => {
              setPortfolioMenuOpen(false);
              setAcademicMenuOpen((value) => !value);
            }}
            aria-expanded={academicMenuOpen}
            className={`mobile-nav-item ${path.startsWith("/observations") || path.startsWith("/curriculum") || path === "/teachers" ? "mobile-nav-active" : ""}`}
          >
            <School size={19} />
            <span>Academic</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setAcademicMenuOpen(false);
            setPortfolioMenuOpen(false);
            setOpen(true);
          }}
          className="mobile-nav-item"
          aria-label="Open all navigation"
        >
          <Menu size={20} />
          <span>More</span>
        </button>
      </nav>
      {selectedRole && (
        <RoleResponsibilityDialog
          position={selectedRole}
          onClose={() => setSelectedRole("")}
        />
      )}
    </>
  );
}
export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter(),
    path = usePathname(),
    [user, setUser] = useState<User | null>(null),
    [checking, setChecking] = useState(Boolean(auth)),
    [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  useEffect(() => {
    let stopPeople = () => {};
    if (!auth) {
      router.replace("/login");
      return;
    }
    const firebaseAuth = auth;
    const stopAuth = onAuthStateChanged(firebaseAuth, (current) => {
      stopPeople();
      if (!current) {
        setUser(null);
        setChecking(false);
        router.replace("/login");
        return;
      }
      stopPeople = subscribeCurrentPerson(
        current.uid,
        (person) => {
          if (person) {
            setUser(current);
            setChecking(false);
            if(!canAccessPath(person,path))router.replace('/dashboard');
            return;
          }
          void signOut(firebaseAuth).finally(() => {
            setUser(null);
            setChecking(false);
            router.replace("/login");
          });
        },
        () =>
          void signOut(firebaseAuth).finally(() => {
            setUser(null);
            setChecking(false);
            router.replace("/login");
          }),
      );
    });
    return () => {
      stopAuth();
      stopPeople();
    };
  }, [router,path]);
  if (checking)
    return (
      <main className="grid min-h-screen place-items-center bg-surface">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-200 border-t-primary" />
          <p className="mt-3 text-sm text-slate-500">
            Checking your session...
          </p>
        </div>
      </main>
    );
  if (!user)
    return (
      <main className="grid min-h-screen place-items-center bg-surface">
        <p className="text-sm text-slate-500">Redirecting to login...</p>
      </main>
    );
  return (
    <>
      <Sidebar user={user} onCollapsedChange={setSidebarCollapsed} />
      <main className={`min-h-screen px-4 pb-24 pt-20 transition-[margin] duration-300 sm:px-6 lg:px-8 lg:pt-8 ${sidebarCollapsed ? "lg:ml-[5.5rem]" : "lg:ml-64"}`}>
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </>
  );
}
