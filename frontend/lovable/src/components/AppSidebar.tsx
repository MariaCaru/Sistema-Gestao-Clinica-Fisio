import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Users, CalendarDays, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

const navItems = [
  { label: "Dashboard", to: "/", icon: LayoutDashboard },
  { label: "Pacientes", to: "/pacientes", icon: Users },
  { label: "Agenda", to: "/agenda", icon: CalendarDays },
];

export function AppSidebar() {
  const { signOut, user } = useAuth();
  const currentPath = useRouterState({ select: (s) => s.location.pathname });

  return (
    <aside className="flex h-screen w-64 flex-col bg-sidebar-bg text-sidebar-foreground">
      {/* Logo */}
      <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-5">
        <BrandLogo className="h-8 w-8" />
        <span className="text-base font-semibold tracking-tight">Clínica Vida+</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.map((item) => {
          const active = currentPath === item.to || (item.to !== "/" && currentPath.startsWith(item.to));
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"
              }`}
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* User / Logout */}
      <div className="border-t border-sidebar-border p-3 space-y-1">
        <div className="mb-2 truncate px-3 text-xs text-sidebar-foreground/50">
          {user?.email}
        </div>
        <ThemeToggle />
        <button
          onClick={() => signOut()}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"
        >
          <LogOut className="h-5 w-5" />
          Sair
        </button>
      </div>
    </aside>
  );
}
