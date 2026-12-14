import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays, ListMusic, Music2, RotateCcw } from "lucide-react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Field, Input } from "../ui/Field";
import { StatCard } from "../ui/StatCard";
import { formatDate, getScheduleStartDate, todayString } from "../../services/dateUtils";
import { formatSongLastSung } from "../../services/songHistory";
import { findIndexedTextMatches } from "../../services/songScoring";
import { calendarDaysBetween, getRotationServiceLabel, hasKeynoteReady, shortRepeatDays } from "../../services/rotationStats";
import { normalizeSearchText, normalizeThemeName, canonicalThemeKey } from "../../services/songUtils";

const rowLimit = 6;
const countLabel = (value, singular, plural = `${singular}s`) => `${value} ${value === 1 ? singular : plural}`;
const songPath = (song) => `/repertorio/${song.id}`;
const songLinkClass = "font-bold text-ink underline-offset-2 hover:text-brass hover:underline";
const schedulePath = (schedule) => `/programacion?${new URLSearchParams(schedule.id ? { schedule: schedule.id } : { date: schedule.date })}`;
const scheduleLabel = (schedule) => `${getRotationServiceLabel(schedule)} · ${formatDate(schedule.date)}`;

function MoreRows({ expanded, onToggle, count }) {
  if (count <= rowLimit) return null;
  return (
    <Button variant="secondary" className="mt-4" onClick={onToggle} aria-expanded={expanded}>
      {expanded ? "Mostrar menos" : `Ver los ${count}`}
    </Button>
  );
}

function RotationSuggestions({ rows, theme, now, nextSchedule, sectionRef }) {
  const [phrase, setPhrase] = useState("");
  const [expanded, setExpanded] = useState(false);
  const today = todayString(now);
  const normalizedPhrase = normalizeSearchText(phrase);
  const searchLyrics = normalizedPhrase.replaceAll(" ", "").length >= 3;
  const suggestions = useMemo(() => {
    if (!theme && !searchLyrics) return [];
    const alreadyScheduled = new Set((nextSchedule?.songs || []).map(({ songId }) => songId).filter(Boolean));
    return rows.flatMap((row) => {
      const song = row.song;
      if (alreadyScheduled.has(song.id)) return [];
      const match = searchLyrics ? findIndexedTextMatches({
        ...song,
        lyricsText: [song.lyricsText, ...(song.lyricsSections || []).map(({ text }) => text)].filter(Boolean).join(" ")
      }, [phrase], { allowWordMatches: false })[0] : null;
      if (searchLyrics && !match) return [];
      const recent = row.latest && calendarDaysBetween(row.latest.date, nextSchedule?.date || today) <= shortRepeatDays;
      return [{ ...row, match, ready: hasKeynoteReady(song), recent }];
    }).sort((a, b) =>
      Number(b.ready) - Number(a.ready)
      || (a.latest?.date || "").localeCompare(b.latest?.date || "")
      || a.count - b.count
      || a.song.title.localeCompare(b.song.title, "es")
    );
  }, [nextSchedule, phrase, rows, searchLyrics, theme, today]);

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 ref={sectionRef} tabIndex={-1} className="scroll-mt-24 text-lg font-bold text-ink">Qué cantar en el próximo servicio</h3>
          {nextSchedule ? <p className="mt-1 text-sm text-ink/65">{scheduleLabel(nextSchedule)}</p> : null}
        </div>
        <Link className={`inline-flex items-center gap-1 text-sm ${songLinkClass}`} to={nextSchedule ? schedulePath(nextSchedule) : "/programacion"}>
          Abrir Programación <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <Field className="mt-4 max-w-lg" label="Palabra o frase de la letra (opcional)">
        <Input value={phrase} onChange={(event) => { setPhrase(event.target.value); setExpanded(false); }} placeholder="Ej. mi esperanza está en Cristo" />
      </Field>
      {suggestions.length ? (
        <>
          <p className="mt-3 text-sm text-ink/65">Primero aparecen los cantos con Keynote listo y más tiempo sin uso registrado.</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(expanded ? suggestions : suggestions.slice(0, rowLimit)).map(({ song, count, latest, match, ready, recent }) => (
              <li key={song.id} className="rounded-xl border border-ink/10 bg-ink/[0.025] p-3">
                <Link className={songLinkClass} to={songPath(song)}>{song.title}</Link>
                <p className="mt-1 text-xs font-semibold text-ink/65">{ready ? "Keynote listo" : "Keynote pendiente"} · {countLabel(count, "uso")} en el periodo</p>
                <p className="mt-1 text-sm text-ink/65">{latest ? formatSongLastSung(latest.date, today) : "Sin fecha de canto registrada"}</p>
                {recent ? <p className="mt-1 text-xs font-semibold text-amber-800 dark:text-amber-200">Uso cercano · {getRotationServiceLabel(latest)}</p> : null}
                {match ? <p className="mt-2 break-words text-sm text-ink/65">«{match.snippet}»</p> : null}
              </li>
            ))}
          </ul>
          <MoreRows expanded={expanded} onToggle={() => setExpanded(!expanded)} count={suggestions.length} />
        </>
      ) : (
        <p className="mt-3 text-sm text-ink/65">
          {searchLyrics ? "No se encontró esa frase en las letras disponibles con estos filtros."
            : theme ? "No hay más opciones para este tema con los filtros actuales."
              : "Elige un tema en los filtros o busca una frase de la letra para ver opciones."}
        </p>
      )}
    </Card>
  );
}

function RepeatsList({ title, repeats, emptyText }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div>
      <h4 className="font-bold text-ink">{title} · {repeats.length}</h4>
      {repeats.length ? (
        <ul className="mt-2 divide-y divide-ink/10">
          {(expanded ? repeats : repeats.slice(0, rowLimit)).map(({ song, previous, current, days, reason }) => (
            <li key={`${song.id}-${current.id || scheduleLabel(current)}`} className="py-2 text-sm">
              <Link className={songLinkClass} to={songPath(song)}>{song.title}</Link>
              {days ? <span className="ml-2 font-semibold text-ink/60">{countLabel(days, "día")} entre usos</span> : null}
              {reason && <span className="ml-2 font-bold text-brass">{reason}</span>}
              <p className="mt-1 text-xs leading-5 text-ink/65">
                <Link className="hover:underline" to={schedulePath(previous)}>{scheduleLabel(previous)}</Link>
                {" → "}
                <Link className="hover:underline" to={schedulePath(current)}>{scheduleLabel(current)}</Link>
              </p>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-ink/60">{emptyText}</p>}
      <MoreRows expanded={expanded} onToggle={() => setExpanded(!expanded)} count={repeats.length} />
    </div>
  );
}

function ThemeOptions({ themes, onSelectTheme, themeFilter, includeSecondary }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? themes : themes.slice(0, rowLimit);
  return (
    <Card>
      <h3 className="text-lg font-bold text-ink">Dónde ampliar o retomar el repertorio</h3>
      <p className="mt-1 text-sm text-ink/65">{includeSecondary ? "Un canto puede aparecer en varios temas. Cada uso cuenta una vez por tema y servicio." : "Cada canto cuenta una vez por servicio y se agrupa por su tema principal."} Los cantos con Keynote listo que quedaron sin uso son opciones para retomar.</p>
      {visible.length ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((theme) => (
            <article key={theme.key} className="rounded-xl border border-ink/10 p-3">
              <h4 className="font-bold capitalize text-ink">{theme.label}</h4>
              <p className="mt-1 text-sm text-ink/65">{countLabel(theme.uses, "uso")} · {theme.used} de {countLabel(theme.total, "canto")} con uso</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
                <div className="h-full rounded-full bg-brass" style={{ width: `${100 * theme.used / theme.total}%` }} />
              </div>
              <p className="mt-2 text-sm text-ink/65">{theme.ready} con Keynote listo · {theme.unusedReady} sin uso y con Keynote listo</p>
              {theme.key && theme.used === theme.total && theme.uses >= theme.total * 2
                ? <p className="mt-2 text-xs font-semibold text-amber-800 dark:text-amber-200">Todas las opciones se usaron. Consideren ampliar este tema.</p>
                : null}
              {theme.key && !themeFilter ? (
                <Button variant="subtle" className="mt-2 px-2" onClick={() => onSelectTheme(theme.label)}>Ver opciones de {theme.label}</Button>
              ) : null}
            </article>
          ))}
        </div>
      ) : <p className="mt-3 text-sm text-ink/65">No hay cantos con estos filtros.</p>}
      <MoreRows expanded={expanded} onToggle={() => setExpanded(!expanded)} count={themes.length} />
    </Card>
  );
}

function RankedSongs({ title, rows, now, emptyText }) {
  const [expanded, setExpanded] = useState(false);
  const today = todayString(now);
  return (
    <Card>
      <h3 className="text-lg font-bold text-ink">{title} · {rows.length}</h3>
      {rows.length ? (
        <ul className="mt-3 divide-y divide-ink/10">
          {(expanded ? rows : rows.slice(0, rowLimit)).map(({ song, count, lastSchedule, latest }) => (
            <li key={song.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2 text-sm">
              <div>
                <Link className={songLinkClass} to={songPath(song)}>{song.title}</Link>
                <p className="mt-0.5 text-xs text-ink/65">
                  {normalizeThemeName(song.mainTheme) || "Sin tema principal"}
                  {hasKeynoteReady(song) ? " · Keynote listo" : ""}
                </p>
                <p className="mt-0.5 text-xs text-ink/65">
                  {lastSchedule ? `Última vez en el periodo: ${formatSongLastSung(lastSchedule.date, today)}`
                    : latest ? `Última vez en el historial: ${formatSongLastSung(latest.date, today)}`
                      : "Sin fecha de canto registrada"}
                </p>
              </div>
              <span className="font-semibold text-ink/65">{countLabel(count, "uso")}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-ink/60">{emptyText}</p>}
      <MoreRows expanded={expanded} onToggle={() => setExpanded(!expanded)} count={rows.length} />
    </Card>
  );
}

export function RotationPanel({ summary, now, themeFilter, onSelectTheme, nextSchedule }) {
  const { rows, uses, distinct, serviceCount, servicesWithMatches, unresolvedCount, sameDay, shortRepeats, medianDays, gapCount, themes } = summary;
  const mostUsed = rows.filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count || a.song.title.localeCompare(b.song.title, "es"));
  const leastUsed = [...mostUsed].reverse();
  const [query, setQuery] = useState("");
  const [allRows, setAllRows] = useState(false);
  const [includeSecondary, setIncludeSecondary] = useState(false);
  const expandedThemes = useMemo(() => {
    const byTheme = new Map();
    for (const {song,count} of rows) {
      const labels = new Map();
      for (const name of [song.mainTheme,...(song.otherThemes || []),...(song.tags || [])]) {
        if (name?.trim()) labels.set(canonicalThemeKey(name), normalizeThemeName(name));
      }
      if (!labels.size) labels.set("", "Sin tema");
      for (const [key,label] of labels) {
        const t = byTheme.get(key) || {key,label,total:0,uses:0,used:0,ready:0,unusedReady:0};
        t.total++;
        t.uses += count;
        if (count) t.used++;
        if (hasKeynoteReady(song)) { t.ready++; if (!count) t.unusedReady++; }
        byTheme.set(key,t);
      }
    }
    return [...byTheme.values()].sort((a,b) => b.uses-a.uses);
  },[rows]);
  const [frequency,setFrequency] = useState("all");
  const { monthly, monthKeys, monthlyRepeats } = summary;
  const topUses = mostUsed.slice(0,5).reduce((sum,row) => sum + row.count, 0);
  const unused = rows.filter(({ count }) => count === 0)
    .sort((a, b) => Number(hasKeynoteReady(b.song)) - Number(hasKeynoteReady(a.song)) || a.song.title.localeCompare(b.song.title, "es"));
  const candidates = frequency === "unused" ? unused : frequency === "once" ? mostUsed.filter(row => row.count === 1) : frequency === "repeat" ? mostUsed.filter(row => row.count > 1) : [...mostUsed,...unused];
  const heatRows = candidates.filter(row => normalizeSearchText(row.song.title).includes(normalizeSearchText(query)));
  const days = medianDays?.toLocaleString("es-MX", { maximumFractionDigits: 1 });
  const suggestionHeading = useRef(null);
  const selectTheme = (theme) => {
    onSelectTheme(theme);
    suggestionHeading.current?.focus();
    suggestionHeading.current?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="space-y-5">
      <RotationSuggestions rows={rows} now={now} theme={themeFilter} nextSchedule={nextSchedule} sectionRef={suggestionHeading} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={CalendarDays} label="Servicios con estos cantos" value={servicesWithMatches} detail={`De ${countLabel(serviceCount, "servicio")} en el periodo y tipo elegidos`} />
        <StatCard icon={Music2} label="Cantos distintos usados" value={distinct} detail={`De ${countLabel(rows.length, "canto disponible", "cantos disponibles")} · ${countLabel(uses, "uso")}`} />
        <StatCard icon={ListMusic} label="Cantos sin uso en el periodo" value={unused.length} detail={`${unused.filter(({ song }) => hasKeynoteReady(song)).length} con Keynote listo`} />
        <StatCard icon={RotateCcw} label="Mediana entre repeticiones" value={days == null ? "—" : `${days} ${medianDays === 1 ? "día" : "días"}`} detail={`${countLabel(gapCount, "intervalo")} entre fechas distintas`} />
      </div>
      <p className="text-sm text-ink/65">Los conteos usan los cantos de las programaciones de servicios ya pasados. La última vez en el historial considera todos los servicios registrados.</p>
      {unresolvedCount > 0 ? <p className="text-sm text-ink/65">{unresolvedCount} {unresolvedCount === 1 ? "entrada sin vínculo claro" : "entradas sin vínculo claro"} con el repertorio en los servicios del periodo. Sus usos quedan fuera de los conteos.</p> : null}
      <Card>
        <h3 className="text-lg font-bold">Rotación por mes</h3>
        <div className="my-4 grid gap-3 text-sm sm:grid-cols-3">
          {[
            ["Cobertura",distinct,rows.length,"cantos utilizados"],
            ["Los cinco más cantados",topUses,uses,"usos acumulados"],
            ["Repeticiones con motivo",monthlyRepeats.filter(r=>r.reason).length,monthlyRepeats.length,"repeticiones en 30 días o menos"]
          ].map(([label,n,total,unit]) => (
            <div key={label} className="rounded-xl bg-ink/5 p-3 text-ink">
              <p className="font-semibold">{label}</p>
              <strong className="my-1 block text-2xl tabular-nums">{total ? Math.round(100*n/total)+"%" : "—"}</strong>
              <div aria-hidden="true" className="mb-2 h-1.5 overflow-hidden rounded-full bg-ink/10">
                <div className="h-full rounded-full bg-teal-700 dark:bg-teal-400" style={{width:(total ? 100*n/total : 0)+"%"}}/>
              </div>
              <p className="text-xs text-ink/65">{n} de {total} {unit}</p>
            </div>
          ))}
        </div>
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por frecuencia">
          {[["all","Todos"],["unused","Sin cantar"],["once","Una vez"],["repeat","Dos o más"]].map(([key,label]) =>
            <Button key={key} variant={key===frequency ? "primary":"subtle"} aria-pressed={key===frequency}
              onClick={()=>{setFrequency(key);setAllRows(false);}}>{label}</Button>)}
        </div>
        <Input placeholder="Buscar un canto en el mapa" aria-label="Buscar un canto en el mapa" value={query} onChange={e => setQuery(e.target.value)} />
        <p className="my-2 text-xs text-ink/65" role="status">{heatRows.length} de {rows.length} cantos. Usos por mes con servicios registrados. El tono más intenso indica tres o más usos. Un guion indica cero.</p>
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-sm"><thead className="sticky top-0 z-10 bg-white"><tr><th className="sticky left-0 bg-white px-2 text-left">Canto</th><th className="px-2">Total</th>{monthKeys.map(m => <th className="p-2" key={m}>{m.slice(5)}/{m.slice(2,4)}</th>)}</tr></thead>
            <tbody>{heatRows.slice(0,allRows ? undefined : 10).map(({song,count}) => <tr key={song.id}>
              <th className="sticky left-0 min-w-32 max-w-36 break-words bg-white p-2 text-left sm:max-w-56"><Link to={songPath(song)}>{song.title}</Link></th>
              <td className="text-center font-bold text-ink">{count}</td>
              {monthKeys.map(m => { const n=monthly.get(song.id)?.[m] || 0;
                return <td key={m} title={song.title+" · "+m+" · "+n} className="p-1 text-center"><span className={"block rounded-md p-2 "+(n>=3?"bg-amber-800 text-white":n===2?"bg-amber-300 text-zinc-950":n?"bg-amber-100 text-zinc-950":"bg-ink/5")}>{n || "—"}</span></td>;
              })}</tr>)}</tbody>
          </table>
        </div>
        {!heatRows.length && <p className="py-3 text-sm text-ink/65">No hay cantos que coincidan con estos filtros.</p>}
        {heatRows.length > 10 && <Button variant="subtle" onClick={() => setAllRows(!allRows)}>{allRows ? "Mostrar menos" : "Ver todos (" + heatRows.length + ")"}</Button>}
      </Card>
      <Card>
        <h3 className="text-lg font-bold text-ink">Repeticiones cercanas</h3>
        <p className="mt-1 text-sm text-ink/65">Revisa el contexto. Una repetición puede encajar con la prédica, el estreno de un canto o una fecha especial.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <RepeatsList title={`En ${shortRepeatDays} días o menos`} repeats={shortRepeats} emptyText="Sin repeticiones cercanas entre fechas distintas." />
          <RepeatsList title="En servicios del mismo día" repeats={sameDay} emptyText="Sin repeticiones el mismo día." />
          <RepeatsList title="Entre 8 y 30 días" repeats={monthlyRepeats.filter(r => r.days > shortRepeatDays).reverse()} emptyText="Sin repeticiones en este intervalo." />
        </div>
      </Card>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={includeSecondary} onChange={e => setIncludeSecondary(e.target.checked)}/>Incluir temas secundarios y etiquetas en el balance</label>
      <ThemeOptions themes={includeSecondary ? expandedThemes : themes} includeSecondary={includeSecondary} onSelectTheme={selectTheme} themeFilter={themeFilter} />
      <div className="grid gap-4 lg:grid-cols-3">
        <RankedSongs title="Más usados" rows={mostUsed} now={now} emptyText="Sin usos registrados en el periodo." />
        <RankedSongs title="Menos usados" rows={leastUsed} now={now} emptyText="Sin usos registrados en el periodo." />
        <RankedSongs title="Sin uso en el periodo" rows={unused} now={now} emptyText="Todos los cantos de la selección tienen uso registrado." />
      </div>
    </div>
  );
}
