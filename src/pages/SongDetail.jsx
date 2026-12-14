import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CalendarPlus, CheckCircle, Copy, Edit3, ExternalLink, FileText, Trash2 } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { FileDiagnosticPanel } from "../components/ui/FileDiagnosticPanel";
import { Modal } from "../components/ui/Modal";
import { SongGithubPdfManager } from "../components/song/SongGithubPdfManager";
import { SongCoverBackdrop, SongCoverImage, songCoverAccentStyle } from "../components/song/SongCoverArtwork";
import { SongCoverManager } from "../components/song/SongCoverManager";
import { SongExternalLinks } from "../components/ui/SongExternalLinks";
import { useAuth } from "../hooks/useAuth";
import { useMusicData } from "../hooks/useMusicData";
import { formatDate, formatScheduleDateWithService, getCurrentOrNextSchedule, getPastSchedules, getServiceDisplayLabel } from "../services/dateUtils";
import { testPublicPdfPath } from "../services/publicPdfTools";
import {
  getSongExternalChordsUrl,
  getSongPdfUrl,
  getSongSpotifyUrl,
  getSongYoutubeUrl,
  collectSongThemes,
  getSongCategoryOptions,
  normalizeSong
} from "../services/songUtils";
import { isPlannedSpecial } from "../services/plannedSong";
import { SongForm } from "./Songs";
import { shouldShowMusicalKeyForUser } from "../services/memberPresentation";
import { downloadSongLyricsPdf, downloadProjection } from "../services/lyricsPdf";

function InfoRow({ label, value }) {
  return (
    <div className="flex justify-between gap-4 border-b border-ink/10 py-2 text-sm last:border-0 dark:border-white/10">
      <dt className="text-ink/50">{label}</dt>
      <dd className="min-w-0 break-words text-right font-semibold text-ink">{value || "--"}</dd>
    </div>
  );
}

function StatusPill({ label, value }) {
  const complete = value === "completado";
  const reviewing = value === "en revisión";
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-bold ${complete ? "bg-brass/15 text-brass" : reviewing ? "bg-blue-gray/15 text-blue-gray" : "bg-ink/7 text-ink/60"}`}>
      {label}: {value || "pendiente"}
    </span>
  );
}

export function SongDetail() {
  const { songId } = useParams();
  const navigate = useNavigate();
  const { canEdit, canDelete, profile } = useAuth();
  const isViewer = profile?.role === "viewer";
  const { songs, schedules, plannedNewSongs = [], themes, duplicateSong, deleteSong, saveSchedule, saveSong, settings, logAuditEvent } = useMusicData();
  const [largeLyrics, setLargeLyrics] = useState(false);
  const [showPdf, setShowPdf] = useState(false);
  const [pdfTest, setPdfTest] = useState(null);
  const [editingSong, setEditingSong] = useState(false);
  const song = normalizeSong(songs.find((item) => item.id === songId), settings.keyPreference || "sharps");
  const showMusicalKey = shouldShowMusicalKeyForUser(profile);

  useEffect(() => {
    setPdfTest(null);
    setLargeLyrics(false);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [songId]);

  if (!song?.id) return <EmptyState title="Canto no encontrado" text="Es posible que haya sido eliminado." />;

  const pdfUrl = getSongPdfUrl(song);
  const youtubeUrl = getSongYoutubeUrl(song);
  const spotifyUrl = getSongSpotifyUrl(song);
  const externalChordsUrl = getSongExternalChordsUrl(song);
  const lyricsSections = (song.lyricsSections || []).filter((section) => section.text?.trim());
  const themeOptions = collectSongThemes(songs, themes);
  const usage = getPastSchedules(schedules)
    .filter((schedule) => !schedule.deleted && schedule.songs?.some((item) => item.songId === song.id))
    .sort((a, b) => `${b.date}${b.time || ""}`.localeCompare(`${a.date}${a.time || ""}`));
  const toneSummary = Number(song.capo || 0) > 0
    ? `Capo ${song.capo} · Suena en ${song.keyWithCapo || song.mainKey || "--"}`
    : `Sin capo · Tono ${song.mainKey || song.keyWithCapo || "--"}`;
  const plannedEntries = (Array.isArray(plannedNewSongs) ? plannedNewSongs : [])
    .filter((item) => item.songId === song.id && !isPlannedSpecial(item))
    .sort((a, b) => b.plannedDate.localeCompare(a.plannedDate));
  const activePlannedEntries = plannedEntries.filter((item) => ["planeado", "listo", "pospuesto"].includes(item.status));
  const introducedEntry = plannedEntries.find((item) => item.status === "estrenado");
  const filterByArtist = (artist) => {
    const value = String(artist || "").trim();
    if (!value) return;
    navigate(`/repertorio?artist=${encodeURIComponent(value)}`);
  };

  const copyPdf = async () => {
    if (pdfUrl) await navigator.clipboard?.writeText(pdfUrl);
  };

  const scheduleSongEntry = () => ({
    songId: song.id,
    titleSnapshot: song.title,
    keySnapshot: song.keyWithCapo || song.mainKey || "",
    pdfUrl,
    notes: song.internalNotes || ""
  });

  const nextNormalService = () => {
    const options = [];
    const now = new Date();
    for (let offset = 0; offset < 14; offset += 1) {
      const date = new Date(now);
      date.setDate(now.getDate() + offset);
      const weekday = date.getDay();
      const day = date.toISOString().slice(0, 10);
      if (weekday === 3) options.push({ date: day, serviceType: "miercoles-oracion", serviceLabel: "Miércoles de oración", time: "19:00" });
      if (weekday === 0) {
        options.push({ date: day, serviceType: "domingo-manana", serviceLabel: "Domingo mañana", time: "11:00" });
        options.push({ date: day, serviceType: "domingo-tarde", serviceLabel: "Domingo tarde", time: "17:00" });
      }
    }
    return options.find((option) => new Date(`${option.date}T${option.time}`) > now) || options[0];
  };

  const addToNextSchedule = async () => {
    const nextSchedule = getCurrentOrNextSchedule(schedules);
    if (nextSchedule) {
      if ((nextSchedule.songs || []).some((item) => item.songId === song.id)) {
        alert("Este canto ya está en la siguiente programación.");
        return;
      }
      const label = `${getServiceDisplayLabel(nextSchedule)} · ${formatDate(nextSchedule.date)} · ${nextSchedule.time || ""}`;
      if (!confirm(`Agregar este canto a la siguiente programación: ${label}`)) return;
      await saveSchedule({ ...nextSchedule, songs: [...(nextSchedule.songs || []), scheduleSongEntry()] });
      await logAuditEvent?.({
        actionType: "update",
        entityType: "schedule",
        entityId: nextSchedule.id,
        entityName: nextSchedule.serviceLabel || nextSchedule.date,
        summary: `Canto agregado a programación: ${song.title}`
      });
      alert("Canto agregado a la siguiente programación.");
      return;
    }

    const service = nextNormalService();
    if (!confirm(`No hay programaciones futuras. ¿Crear ${service.serviceLabel} para ${formatDate(service.date)} con este canto incluido?`)) return;
    await saveSchedule({
      ...service,
      type: service.serviceLabel,
      leader: "",
      songs: [scheduleSongEntry()],
      generalNotes: "",
      status: "confirmed"
    });
    alert("Se creó la siguiente programación normal con este canto incluido.");
    navigate("/programacion");
  };

  const removeCurrentSong = async () => {
    if (!confirm(`¿Eliminar este canto del repertorio?\n\nEsta acción quitará "${song.title}" del repertorio y de futuras selecciones. El historial de programaciones pasadas conservará el nombre guardado.`)) return;
    try {
      await deleteSong(song.id);
      alert("Canto eliminado del repertorio.");
      navigate("/repertorio");
    } catch (error) {
      alert(error?.message || "No se pudo eliminar el canto.");
    }
  };

  return (
    <div className="space-y-4" key={song.id}>
      <Button variant="subtle" onClick={() => navigate(-1)}>
        <ArrowLeft className="h-4 w-4" />
        Volver
      </Button>

      <Card className="relative overflow-hidden bg-white text-ink dark:bg-zinc-950 dark:text-white" style={songCoverAccentStyle(song)}>
        <SongCoverBackdrop song={song} />
        <div className="relative z-[1] flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <SongCoverImage song={song} wrapperClassName="h-16 w-16 rounded-2xl border border-white/15 shadow-2xl sm:h-32 sm:w-32" />
            <div className="min-w-0">
            {!isViewer ? <p className="text-sm font-semibold uppercase tracking-wide text-brass">{song.category || "normal"}</p> : null}
            <h2 className="mt-1 break-words text-2xl font-bold sm:text-4xl">{song.title}</h2>
            {song.artistOrSource ? (
              <button
                type="button"
                className="mt-2 block text-left font-semibold text-ink/60 underline-offset-2 transition hover:text-brass hover:underline dark:text-white/65 dark:hover:text-brass"
                onClick={() => filterByArtist(song.artistOrSource)}
              >
                {song.artistOrSource}
              </button>
            ) : (
              <p className="mt-2 text-ink/60 dark:text-white/65">Sin artista registrado</p>
            )}
            {!isViewer ? <div className="mt-3 flex flex-wrap gap-2">
              {song.mainTheme ? <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brass">{song.mainTheme}</span> : null}
              {(song.otherThemes || []).map((theme) => (
                <span key={theme} className="rounded-full bg-ink/8 px-3 py-1 text-xs font-semibold text-ink/70 dark:bg-white/10 dark:text-white/70">{theme}</span>
              ))}
            </div> : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 xl:max-w-xs xl:justify-end">
            {pdfUrl && <Button onClick={() => setShowPdf(true)}><FileText size={17}/>Ver PDF</Button>}
            {canEdit && <Button variant="secondary" onClick={() => setEditingSong(true)}><Edit3 size={16}/>Editar canto</Button>}
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ink/10 pt-4 text-sm dark:border-white/15">
          {showMusicalKey && <span className="rounded-lg bg-ink px-3 py-2 font-semibold text-white">{toneSummary}</span>}
          {!isViewer && <span><strong>{usage.length}</strong> {usage.length === 1 ? "servicio registrado" : "servicios registrados"}</span>}
          {!isViewer && usage[0] && <span>Última vez · {formatDate(usage[0].date)}</span>}
        </div>
      </Card>

      <div className={`grid gap-5 ${isViewer ? "" : "xl:grid-cols-[1fr_380px]"}`}>
        <div className="space-y-5">
          <Card>
            <h3 className="text-lg font-bold text-ink">Material de ensayo</h3>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {pdfUrl && <a className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-ink/5 px-3 text-sm font-semibold text-ink" href={pdfUrl} target="_blank" rel="noreferrer"><ExternalLink size={16}/>Abrir PDF</a>}
              {pdfUrl && !isViewer && <Button variant="subtle" onClick={copyPdf}><Copy size={16}/>Copiar enlace</Button>}
              <Button variant="secondary" onClick={() => downloadSongLyricsPdf(song)}><FileText size={16}/>Exportar letra</Button>
            </div>
            {!pdfUrl && <p className="mt-2 text-sm text-ink/60">PDF de acordes pendiente.</p>}
            <div className="mt-4 flex flex-wrap gap-3">
              <SongExternalLinks youtubeUrl={youtubeUrl} spotifyUrl={spotifyUrl} songTitle={song.title} compact={false} />
              {externalChordsUrl ? <a href={externalChordsUrl} target="_blank" rel="noreferrer"><Button variant="subtle"><ExternalLink className="h-4 w-4" />Acordes externos</Button></a> : null}
              {!youtubeUrl && !spotifyUrl && !externalChordsUrl ? <p className="text-sm text-ink/55">Sin enlaces de escucha registrados.</p> : null}
            </div>
          </Card>

          {!isViewer && song.internalNotes ? <Card>
            <h3 className="text-lg font-bold text-ink">Comentario</h3>
            <p className="mt-3 text-sm leading-6 text-ink/62">{song.internalNotes || "Sin comentarios."}</p>
          </Card> : null}

          {activePlannedEntries.length || introducedEntry ? (
            <Card>
              <div className="flex items-center gap-2">
                <CalendarPlus className="h-5 w-5 text-brass" />
                <h3 className="text-lg font-bold text-ink">{activePlannedEntries.length ? "Canto nuevo planeado" : "Canto estrenado"}</h3>
              </div>
              <div className="mt-4 space-y-2">
                {(activePlannedEntries.length ? activePlannedEntries : [introducedEntry]).map((item) => (
                  <div key={item.id} className="rounded-2xl bg-brass/10 p-3 text-sm">
                    <p className="font-bold text-ink">{item.status === "estrenado" ? `Estrenado el ${formatDate(item.plannedDate)}` : formatDate(item.plannedDate)}</p>
                    <p className="mt-1 capitalize text-ink/60">{String(item.serviceType || "").replaceAll("_", " ")} · {item.status}</p>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {lyricsSections.length ? (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-ink">Letra por secciones</h3>
                <Button variant="subtle" aria-pressed={largeLyrics} onClick={() => setLargeLyrics(!largeLyrics)}>{largeLyrics ? "Tamaño normal" : "Ampliar letra"}</Button>
              </div>
              <Button className="mt-3" variant="secondary" onClick={() => downloadProjection(song)}>Descargar láminas PDF · 16:9</Button>
              <p className="mt-2 text-xs text-ink/65">Se respeta el orden de las secciones. Revisa los cortes antes de proyectar.</p>
              <div className="mt-4 space-y-4">
                {lyricsSections.map((section, index) => (
                  <div key={`${section.type}-${index}`} className="rounded-2xl bg-ink/5 p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-brass">{section.type}</p>
                    <pre className={`mt-3 whitespace-pre-wrap break-words font-sans text-ink ${largeLyrics ? "text-2xl leading-relaxed" : "text-base leading-8"}`}>{section.text}</pre>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        {!isViewer ? <aside className="space-y-4">
          <Card>
            <h3 className="font-bold text-ink">Datos musicales</h3>
            <dl className="mt-4 space-y-2">
              <InfoRow label="Tema principal" value={song.mainTheme} />
              <InfoRow label="Otros temas" value={(song.otherThemes || []).join(", ")} />
              {showMusicalKey ? <InfoRow label="Tono" value={toneSummary} /> : null}
              {Number(song.capo || 0) > 0 ? <InfoRow label="Tono base" value={song.mainKey} /> : null}
              <InfoRow label="Cambio de tono" value={song.hasKeyChange ? "Sí" : "No"} />
              <InfoRow label="Formato" value={song.format} />
              <InfoRow label="Ya se ha cantado" value={song.sungBefore ? "Sí" : "No"} />
              <InfoRow label="Última vez en la app" value={usage[0] ? formatScheduleDateWithService(usage[0]) : song.lastUsedAt ? formatDate(song.lastUsedAt) : "Sin registro"} />
              <InfoRow label="Índice PDF" value={song.pdfIndexStatus === "indexed" ? "PDF indexado" : song.pdfIndexStatus === "no_text" ? "Sin texto seleccionable" : song.pdfIndexStatus === "failed" ? "Error al indexar" : "PDF no indexado"} />
            </dl>
          </Card>

          <Card>
            <h3 className="font-bold text-ink">Estado de revisión</h3>
            <div className="mt-4 flex flex-wrap gap-2">
              <StatusPill label="Musical" value={song.musicReviewStatus} />
              <StatusPill label="Keynote" value={song.keynoteReviewStatus} />
              <StatusPill label="PDF" value={song.pdfReviewStatus} />
            </div>
          </Card>

          <Card>
            <details><summary className="cursor-pointer font-bold text-ink">Historial de uso · {usage.length}</summary>
            <div className="mt-4 space-y-2">
              {usage.length ? usage.map((schedule) => (
                <div key={schedule.id} className="rounded-2xl bg-ink/5 p-3 text-sm">
                  <p className="font-semibold text-ink">{formatScheduleDateWithService(schedule)}</p>
                  <p className="text-ink/55">{schedule.time || "Sin hora"} · {schedule.leader || "Sin líder de adoración"}</p>
                </div>
              )) : <p className="text-sm text-ink/55">Sin historial de programación.</p>}
            </div>
            </details>
          </Card>
        </aside> : null}
      </div>

      {!isViewer && (canEdit || canDelete || song.localPdfPath) && (
        <Card>
          <details>
            <summary className="cursor-pointer font-semibold text-ink">Administrar portada y archivos</summary>
            <div className="mt-4 space-y-4">
              {canEdit && <SongCoverManager song={song}/>}
              {canEdit && <SongGithubPdfManager song={song}/>}
              {song.localPdfPath && pdfUrl && <Button variant="secondary" onClick={async () => setPdfTest(await testPublicPdfPath(song.localPdfPath, song.pdfVersion))}><CheckCircle size={16}/>Diagnosticar archivo</Button>}
              <FileDiagnosticPanel result={pdfTest}/>
              {canDelete && <div className="border-t border-ink/10 pt-4"><Button variant="danger" onClick={removeCurrentSong}><Trash2 size={16}/>Eliminar canto</Button></div>}
            </div>
          </details>
        </Card>
      )}

      <Modal
        open={showPdf}
        title="PDF de letra y acordes"
        onClose={() => setShowPdf(false)}
        wide
        centered
        panelClassName="flex h-[min(94dvh,920px)] flex-col"
        contentClassName="min-h-0 flex-1"
      >
        {pdfUrl ? (
          <div className="flex h-full min-h-0 flex-col gap-3">
            <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-inner dark:border-white/15 dark:bg-black">
              <iframe
                title={`PDF ${song.title}`}
                src={pdfUrl}
                className="h-full min-h-[55dvh] w-full touch-pan-y"
              />
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 pb-[env(safe-area-inset-bottom)]">
              <p className="text-xs text-ink/55 dark:text-white/60 sm:text-sm">Puedes deslizar el documento dentro de esta ventana.</p>
              <a href={pdfUrl} target="_blank" rel="noreferrer">
                <Button variant="secondary"><ExternalLink className="h-4 w-4" />Abrir en otra pestaña</Button>
              </a>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={editingSong} title="Editar canto" onClose={() => setEditingSong(false)} wide>
        <SongForm
            initialSong={song}
            themes={themeOptions}
            categoryOptions={getSongCategoryOptions(settings, songs, song.category)}
          keyPreference={settings.keyPreference || "sharps"}
          onCancel={() => setEditingSong(false)}
          onSubmit={async (updatedSong) => {
            await saveSong({ ...updatedSong, id: song.id });
            setEditingSong(false);
          }}
        />
      </Modal>
    </div>
  );
}
