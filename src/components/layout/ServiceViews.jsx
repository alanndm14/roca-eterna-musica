import { Link } from "react-router-dom";
import { CalendarDays, Edit3 } from "lucide-react";

export function ServiceViews({schedule}) {
  const path="/programacion"+(schedule?.id ? "?schedule="+encodeURIComponent(schedule.id) : "");
  return <nav aria-label="Servicio" className="flex items-center justify-between gap-2 text-sm font-semibold text-ink dark:!text-white">
    <Link className="inline-flex min-h-11 items-center gap-2" to={path}><CalendarDays size={17}/>Calendario</Link>
    {schedule?.id && <Link className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink px-4 text-white dark:bg-brass dark:!text-black" to={path+"&action=edit"}><Edit3 size={17}/>Editar</Link>}
  </nav>;
}
