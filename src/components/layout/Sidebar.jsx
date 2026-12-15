import { Fragment } from "react";
import { NavLink } from "react-router-dom";
import { appLogo, fallbackAppLogo } from "../../assets/logo";
import { preloadRoutePath } from "../../services/routePreload";
import { requestRouteScrollReset } from "../../services/navigationMemory";
import { getVisibleNavItems } from "./navigation";

export function Sidebar({
  profile,
  collapsed = false,
  logoSrc = appLogo,
  logoAlt = "Roca Eterna Música",
  logoMode = "light",
  onNavigate
}) {
  const visibleName = profile?.preferredDisplayName || profile?.displayName || profile?.email;
  const navItems = getVisibleNavItems(profile).filter(item => !item.searchOnly);

  return (
    <aside className={`app-sidebar fixed left-0 top-0 hidden h-screen flex-col bg-ink px-4 py-6 text-white transition-all duration-200 lg:flex ${collapsed ? "w-20" : "w-64"}`}>
      <div className={`flex items-center ${collapsed ? "justify-center" : "gap-3"}`}>
        <img
          src={logoSrc}
          onError={(event) => {
            event.currentTarget.src = fallbackAppLogo;
          }}
          alt={logoAlt}
          className={`h-12 w-12 rounded-2xl object-contain p-1 ${logoMode === "dark" ? "bg-zinc-950" : "bg-white"}`}
        />
        {!collapsed ? (
          <div>
            <p className="text-sm font-bold">Roca Eterna</p>
            <p className="text-xs text-white/55">Música</p>
          </div>
        ) : null}
      </div>

      <nav className="mt-7 min-h-0 space-y-1 overflow-y-auto pb-3">
        {navItems.map((item) => (
          <Fragment key={item.path}>
          {["/historial", "/configuracion"].includes(item.path) && (
            <div aria-hidden="true" className="nav-group">{!collapsed && (item.path === "/historial" ? "Seguimiento" : "Sistema")}</div>
          )}
          <NavLink
            aria-label={item.label}
            to={item.path}
            end={item.path === "/"}
            data-tour={item.tourId}
            title={collapsed ? item.label : undefined}
            onPointerEnter={() => preloadRoutePath(item.path)}
            onFocus={() => preloadRoutePath(item.path)}
            onTouchStart={() => preloadRoutePath(item.path)}
            onClick={(event) => {
              if (onNavigate) {
                onNavigate(event, item.path);
                return;
              }
              const currentPath = window.location.hash.replace(/^#/, "").split("?")[0];
              if (currentPath === item.path || currentPath.startsWith(`${item.path}/`)) {
                requestRouteScrollReset(item.path);
                if (currentPath === item.path) window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
              }
            }}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl py-2.5 text-sm font-semibold transition ${
                collapsed ? "justify-center px-0" : "px-4"
              } ${isActive ? "bg-white text-ink" : "text-white/80 hover:bg-white/8 hover:text-white"}`
            }
          >
            <item.icon className="h-5 w-5 shrink-0" />
            {!collapsed ? <span className="min-w-0 flex-1">{item.label}</span> : null}
          </NavLink>
          </Fragment>
        ))}
      </nav>

      <div className="mt-auto flex items-center gap-3 border-t border-white/15 pt-4">
        <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 font-semibold text-amber-100">{visibleName?.[0]?.toUpperCase()}</span>
        {!collapsed && <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{visibleName}</p>
          <p className="text-xs text-white/70">{{admin:"Administrador", editor:"Editor", viewer:"Consulta"}[profile?.role]}</p>
        </div>}
      </div>
    </aside>
  );
}
