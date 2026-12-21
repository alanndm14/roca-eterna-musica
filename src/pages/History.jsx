import {getRecordedServices} from "../services/songHistory";
import {getRotationServiceLabel} from "../services/rotationStats";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, Download, LayoutGrid, List, RotateCcw } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { Input, Select } from "../components/ui/Field";
import { SongNameLink } from "../components/ui/SongNameLink";
import { ServiceReviewPanel } from "../components/smart/ServiceReviewPanel";
import { ServiceFollowUpPanel } from "../components/smart/ServiceFollowUpPanel";
import { useAuth } from "../hooks/useAuth";
import { useMusicData } from "../hooks/useMusicData";
import { formatDate, todayString } from "../services/dateUtils";
import { isNoteworthySongFollowUp, reviewServiceSchedule } from "../services/songScoring";

const csvEscape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

export function History() {
  const { canEdit } = useAuth();
  const { songs, schedules, saveServiceFollowUp, closeScheduleService } = useMusicData();
  const [view, setView] = useState("cards");
  const [query, setQuery] = useState("");
  const [serviceType, setServiceType] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [leaderFilter, setLeaderFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [readinessFilter, setReadinessFilter] = useState("all");
  const [followUpFilter, setFollowUpFilter] = useState("all");
  const [songCountFilter, setSongCountFilter] = useState("all");
  const [sort, setSort] = useState("desc");
  const [expandedScheduleId, setExpandedScheduleId] = useState("");
  const past = getRecordedServices(songs,schedules).map(row=>row.schedule);
  const pastPending = useMemo(() => past
    .map((schedule) => ({ schedule, review: reviewServiceSchedule(schedule, songs, schedules) }))
    .filter((item) => item.review.score < 100)
    .slice(0, 6), [past, schedules, songs]);

  const scheduleReviews = useMemo(() => {
    const map = new Map();
    past.forEach((schedule) => map.set(schedule.id || `${schedule.date}-${schedule.time}`, reviewServiceSchedule(schedule, songs, schedules)));
    return map;
  }, [past, schedules, songs]);
  const getReviewForSchedule = (schedule) => scheduleReviews.get(schedule.id || `${schedule.date}-${schedule.time}`) || reviewServiceSchedule(schedule, songs, schedules);
  const serviceTypes = [...new Set(past.map((schedule) => getRotationServiceLabel(schedule)).filter(Boolean))];
  const leaders = [...new Set(past.map((schedule) => schedule.leader).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const list = past.filter((schedule) => {
      const service = getRotationServiceLabel(schedule);
      const review = scheduleReviews.get(schedule.id || `${schedule.date}-${schedule.time}`) || { score: 0 };
      const songCount = (schedule.songs || []).length;
      const text = [
        schedule.date,
        service,
        schedule.serviceLabel,
        schedule.type,
        schedule.leader,
        schedule.status,
        ...(schedule.songs || []).map((song) => song.titleSnapshot)
      ].join(" ").toLowerCase();
      const matchesText = !term || text.includes(term);
      const matchesService = serviceType === "all" || [schedule.serviceType, service, schedule.serviceLabel, schedule.type].includes(serviceType);
      const matchesDate = !dateFilter || schedule.date === dateFilter;
      const matchesLeader = leaderFilter === "all" || schedule.leader === leaderFilter;
      const matchesStatus = statusFilter === "all"
        || (statusFilter === "cerrada" && ["cerrada", "realizado"].includes(schedule.status))
        || schedule.status === statusFilter;
      const matchesReadiness = readinessFilter === "all"
        || (readinessFilter === "ready" && review.score >= 90)
        || (readinessFilter === "pending" && review.score < 100)
        || (readinessFilter === "risk" && review.score < 70);
      const matchesFollowUp = followUpFilter === "all"
        || (followUpFilter === "with" && Boolean(schedule.serviceFollowUp))
        || (followUpFilter === "without" && !schedule.serviceFollowUp)
        || (followUpFilter === "issues" && Object.values(schedule.serviceFollowUp?.songs || {}).some((item) => item.resolved !== true && isNoteworthySongFollowUp(item)))
        || (followUpFilter === "resolved" && Object.values(schedule.serviceFollowUp?.songs || {}).some((item) => item.resolved === true))
        || (followUpFilter === "snapshot" && Boolean(schedule.serviceReviewSnapshot));
      const matchesSongCount = songCountFilter === "all"
        || (songCountFilter === "few" && songCount < 3)
        || (songCountFilter === "normal" && songCount >= 3 && songCount <= 5)
        || (songCountFilter === "many" && songCount > 5);
      return matchesText && matchesService && matchesDate && matchesLeader && matchesStatus && matchesReadiness && matchesFollowUp && matchesSongCount;
    });
    return list.sort((a, b) => {
      const left = `${a.date}${a.time || ""}`;
      const right = `${b.date}${b.time || ""}`;
      return sort === "asc" ? left.localeCompare(right) : right.localeCompare(left);
    });
  }, [dateFilter, followUpFilter, leaderFilter, past, query, readinessFilter, scheduleReviews, serviceType, songCountFilter, sort, statusFilter]);

  const clearFilters = () => {
    setQuery("");
    setServiceType("all");
    setDateFilter("");
    setLeaderFilter("all");
    setStatusFilter("all");
    setReadinessFilter("all");
    setFollowUpFilter("all");
    setSongCountFilter("all");
    setSort("desc");
  };

  const exportHistory = () => {
    const songById = new Map(songs.map((song) => [song.id, song]));
    const rows = [
      ["fecha", "servicio", "hora", "lider_de_adoracion", "cantos_en_orden", "tonos", "capo", "notas_por_canto", "notas_generales", "estado_interno", "creado_por", "actualizado_por"],
      ...filtered.map((schedule) => [
        schedule.date,
        getRotationServiceLabel(schedule),
        schedule.time || "",
        schedule.leader || "",
        (schedule.songs || []).map((song, index) => `${index + 1}. ${song.titleSnapshot}`).join(" | "),
        (schedule.songs || []).map((song) => song.keySnapshot || songById.get(song.songId)?.mainKey || "").join(" | "),
        (schedule.songs || []).map((song) => songById.get(song.songId)?.capo ?? "").join(" | "),
        (schedule.songs || []).map((song, index) => `${index + 1}. ${song.notes || ""}`).join(" | "),
        schedule.generalNotes || "",
        schedule.status || "",
        schedule.createdBy || "",
        schedule.updatedBy || ""
      ])
    ];
    const blob = new Blob([`\ufeff${rows.map((row) => row.map(csvEscape).join(",")).join("\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `historial-programaciones-roca-eterna-${todayString()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Link className="inline-flex min-h-10 items-center font-semibold" to="/programacion">← Servicios</Link>
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ink">{filtered.length} {filtered.length === 1 ? "servicio realizado" : "servicios realizados"}</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant={view === "cards" ? "primary" : "secondary"} onClick={() => setView("cards")}><LayoutGrid className="h-4 w-4" />Tarjetas</Button>
              <Button variant={view === "list" ? "primary" : "secondary"} onClick={() => setView("list")}><List className="h-4 w-4" />Lista compacta</Button>
              <Button variant="secondary" onClick={exportHistory}><Download className="h-4 w-4" />Exportar historial</Button>
            </div>
          </div>
          <div className="mt-4 grid gap-2 md:grid-cols-[2fr_1fr_1fr]">
            <Input placeholder="Buscar canto, servicio o líder" value={query} onChange={(event) => setQuery(event.target.value)} />
            <Input aria-label="Fecha del servicio" type="date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} />
            <Select value={serviceType} onChange={(event) => setServiceType(event.target.value)}>
              <option value="all">Todos los servicios</option>
              {serviceTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </Select>
          </div>
          <details className="mt-3">
            <summary className="cursor-pointer py-1 text-sm font-semibold text-ink">Orden y filtros {[leaderFilter,statusFilter,readinessFilter,followUpFilter,songCountFilter].some(f=>f!=="all") && "· activos"}</summary>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Select value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="desc">Fecha descendente</option>
              <option value="asc">Fecha ascendente</option>
            </Select>
            <Select value={leaderFilter} onChange={(event) => setLeaderFilter(event.target.value)}>
              <option value="all">Todos los líderes</option>
              {leaders.map((leader) => <option key={leader} value={leader}>{leader}</option>)}
            </Select>
            <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">Todos los estados</option>
              <option value="cerrada">Cerrados / realizados</option>
              <option value="confirmed">Confirmados</option>
              <option value="realizado">Realizado</option>
            </Select>
            <Select value={readinessFilter} onChange={(event) => setReadinessFilter(event.target.value)}>
              <option value="all">Toda preparación</option>
              <option value="ready">Listos 90%+</option>
              <option value="pending">Con pendientes</option>
              <option value="risk">Riesgo menor a 70%</option>
            </Select>
            <Select value={followUpFilter} onChange={(event) => setFollowUpFilter(event.target.value)}>
              <option value="all">Todo seguimiento</option>
              <option value="with">Con seguimiento</option>
              <option value="without">Sin seguimiento</option>
              <option value="issues">Con cantos por corregir</option>
              <option value="resolved">Con pendientes corregidos</option>
              <option value="snapshot">Con revisión guardada</option>
            </Select>
            <Select value={songCountFilter} onChange={(event) => setSongCountFilter(event.target.value)}>
              <option value="all">Cualquier cantidad</option>
              <option value="few">Menos de 3 cantos</option>
              <option value="normal">3 a 5 cantos</option>
              <option value="many">Más de 5 cantos</option>
            </Select>
            <Button variant="subtle" onClick={clearFilters}><RotateCcw className="h-4 w-4" />Limpiar</Button>
          </div>
          </details>
        </Card>

        {filtered.length && view === "cards" ? filtered.map((schedule) => {
          const scheduleKey = schedule.id || `${schedule.date}-${schedule.time}`;
          const review = getReviewForSchedule(schedule);
          const expanded = expandedScheduleId === scheduleKey;
          const noteworthyCount = Object.values(schedule.serviceFollowUp?.songs || {}).filter((item) => isNoteworthySongFollowUp(item)).length;
          return (
            <Card key={scheduleKey}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-ink">{formatDate(schedule.date)} · {getRotationServiceLabel(schedule)}</h2>
                  <p className="mt-1 text-sm text-ink/55">{schedule.time || "Sin hora"} · {schedule.leader || "Sin líder de adoración"} · {(schedule.songs || []).length} cantos</p>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
                    <span className="rounded-full bg-brass/12 px-3 py-1 text-brass">Preparación {review.score}%</span>
                    <span className="rounded-full bg-ink/5 px-3 py-1 text-ink/60">{review.snapshot ? "Estado al cierre" : "Estimación actual"}</span>
                    {noteworthyCount ? <span className="rounded-full bg-amber-500/12 px-3 py-1 text-amber-700 dark:text-amber-200">{noteworthyCount} canto(s) con observaciones</span> : null}
                  </div>
                </div>
                <Button variant="secondary" onClick={() => setExpandedScheduleId(expanded ? "" : scheduleKey)}>
                  {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  {expanded ? "Cerrar detalle" : "Ver detalle"}
                </Button>
              </div>
              {expanded ? (
                <div className="mt-5 grid gap-4">
                  <ServiceReviewPanel review={review} compact />
                  <div className="flex flex-wrap gap-2">
                    {(schedule.songs || []).map((song, index) => (
                      <span key={`${song.songId}-${index}`} className="rounded-full bg-ink/5 px-3 py-2 text-sm font-semibold text-ink">
                        <SongNameLink songId={song.songId} title={song.titleSnapshot} songs={songs}>{song.titleSnapshot}</SongNameLink>{song.keySnapshot ? ` · ${song.keySnapshot}` : ""}
                      </span>
                    ))}
                  </div>
                  <ServiceFollowUpPanel schedule={schedule} canEdit={canEdit} compact onSave={saveServiceFollowUp} onCloseService={closeScheduleService} />
                </div>
              ) : null}
            </Card>
          );
        }) : null}

        {filtered.length && view === "list" ? (
          <Card>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-ink/45">
                  <tr>
                    <th className="px-3 py-2">Fecha</th>
                    <th className="px-3 py-2">Servicio</th>
                    <th className="px-3 py-2">Líder de adoración</th>
                    <th className="px-3 py-2">Cantos</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((schedule) => (
                    <tr key={schedule.id} className="border-t border-ink/10">
                      <td className="px-3 py-3 font-semibold text-ink">{formatDate(schedule.date)}</td>
                      <td className="px-3 py-3 text-ink/60">{getRotationServiceLabel(schedule)}</td>
                      <td className="px-3 py-3 text-ink/60">{schedule.leader || "--"}</td>
                      <td className="px-3 py-3 text-ink/70">{(schedule.songs || []).map((song) => song.titleSnapshot).join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : null}

        {!filtered.length ? (
          <EmptyState title="Aún no hay programaciones realizadas dentro de la app." text="Cuando marques o registres servicios pasados, aparecerán en esta sección." />
        ) : null}
      </div>

      <aside className="space-y-4">
        <Card>
          <h3 className="font-bold text-ink">Pendientes recientes</h3>
          <div className="mt-4 space-y-3">
            {pastPending.length ? pastPending.map(({ schedule, review }) => (
              <button key={schedule.id || `${schedule.date}-${schedule.time}`} type="button" onClick={() => setExpandedScheduleId(schedule.id || `${schedule.date}-${schedule.time}`)} className="w-full rounded-2xl bg-ink/5 p-3 text-left transition hover:bg-brass/10">
                <p className="font-bold text-ink">{formatDate(schedule.date)} · {getRotationServiceLabel(schedule)}</p>
                <p className="mt-1 text-sm text-ink/55">Preparación {review.score}%</p>
                <ul className="mt-2 space-y-1 text-xs font-semibold text-ink/60">
                  {(review.groups || []).slice(0, 3).map((group) => <li key={group.title}>{group.title}: {group.items.length}</li>)}
                </ul>
              </button>
            )) : <p className="text-sm text-ink/55">No hay pendientes registrados.</p>}
          </div>
        </Card>
        <Link className="block rounded-xl border border-ink/10 p-3 text-center text-sm font-semibold text-ink dark:border-white/10" to="/estadisticas">Ver rotación del repertorio →</Link>
      </aside>
    </div>
  );
}
