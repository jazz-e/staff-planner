import { NavLink, Outlet } from "react-router-dom";
import { CalendarCheck, CalendarRange, ClipboardCheck, Home, LayoutGrid, Settings, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isManager, useSession } from "@/context/Session";
import { RoleBadge } from "@/components/Status";
import { WeekPicker } from "@/components/WeekPicker";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Home", Icon: Home, show: () => true, id: "home" },
  { to: "/availability", label: "My Availability", Icon: CalendarCheck, show: () => true, id: "availability" },
  { to: "/rota", label: "My Rota", Icon: CalendarRange, show: () => true, id: "rota" },
  { to: "/planner", label: "Weekly Planner", Icon: LayoutGrid, show: isManager, id: "planner" },
  { to: "/coverage", label: "Coverage", Icon: Users, show: isManager, id: "coverage" },
  { to: "/publish", label: "Publish & Review", Icon: ClipboardCheck, show: isManager, id: "publish" },
  { to: "/admin", label: "Administration", Icon: Settings, show: (p) => p?.role === "admin", id: "admin" },
];

export const AppShell = () => {
  const { person, choose } = useSession();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3 md:px-6">
          <div className="flex items-center gap-2 mr-auto">
            <div className="grid h-9 w-9 place-items-center rounded-md bg-teal-700 text-white font-bold">SP</div>
            <span className="text-lg font-semibold tracking-tight">Shift Planner</span>
          </div>
          <WeekPicker />
          <div className="flex items-center gap-2 rounded-md border px-3 py-1.5" data-testid="current-person">
            <UserRound className="h-4 w-4 text-slate-500" aria-hidden />
            <span className="text-sm font-medium max-w-[14rem] truncate" data-testid="current-person-name">{person.name}</span>
            <RoleBadge role={person.role} />
          </div>
          <Button variant="ghost" className="h-11" onClick={() => choose().catch(() => toast.error("Could not complete sign out."))} data-testid="switch-person-btn">Sign out</Button>
        </div>
        <nav className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-4 pb-2 md:px-6" aria-label="Main">
          {NAV.filter((n) => n.show(person)).map(({ to, label, Icon, id }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              data-testid={`nav-${id}`}
              className={({ isActive }) =>
                cn(
                  "flex h-11 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors",
                  isActive ? "bg-teal-50 text-teal-800" : "text-slate-600 hover:bg-slate-100"
                )
              }
            >
              <Icon className="h-4 w-4" aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 py-6 md:px-6">
        <Outlet />
      </main>
    </div>
  );
};

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4 fade-up">
    <div>
      <h1 className="text-2xl font-semibold tracking-tight" data-testid="page-title">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>
);
