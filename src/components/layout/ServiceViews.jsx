import { Link } from "react-router-dom";
import { CalendarDays, Music2 } from "lucide-react";

export function ServiceViews({ schedule, live = false }) {
  const selection = schedule?.id ? "schedule=" + encodeURIComponent(schedule.id) : "";
  return <nav aria-label="Vistas de servicios" className="flex rounded-2xl bg-ink/5 p-1 dark:bg-white/10">
    {[[false, "Programar", CalendarDays], [true, "Ver servicio", Music2]].map(([service, label, Icon]) => {
      const active = service === live;
      const params = new URLSearchParams(selection);
      if (service) params.set("view", "servicio");
      else params.set("tab", "programa");
      const style = "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold ";
      const content = <><Icon size={17}/>{label}</>;
      return active
        ? <span key={label} aria-current="page" className={style + "bg-ink text-white dark:bg-[#d4b575] dark:!text-[#172c2c]"}>{content}</span>
        : <Link key={label} data-tour={service ? "service-view" : undefined} to={"/programacion?" + params}
            onClick={() => window.scrollTo(0, 0)} className={style + "text-ink/75 hover:bg-brass/15 dark:!text-white dark:hover:bg-white/15"}>{content}</Link>;
    })}
  </nav>;
}
