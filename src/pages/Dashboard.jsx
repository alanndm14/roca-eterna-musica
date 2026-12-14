import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Listen } from "../components/ui/Listen";
import { BellRing, CalendarPlus, Clock, ExternalLink, FileClock, ListPlus, Music2, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { SongExternalLinks } from "../components/ui/SongExternalLinks";
import { StatCard } from "../components/ui/StatCard";
import { useAuth } from "../hooks/useAuth";
import { useMusicData } from "../hooks/useMusicData";
import { formatDate, getCurrentOrNextSchedule, getEstimatedServiceEndDate, getScheduleStartDate, getServiceDisplayLabel, isCountableSchedule, todayString } from "../services/dateUtils";
import { getSongPdfUrl, getSongSpotifyUrl, getSongYoutubeUrl, normalizeSearchText } from "../services/songUtils";
import { diagnosePushNotifications, enablePushNotificationsForUser, ensurePushBroadcastSubscription, getCurrentPushTokenForUser } from "../services/pushNotifications";
import { AndroidNotificationPermissionWizard } from "../components/notifications/AndroidNotificationPermissionWizard";
import { isPushBackendConfigured, sendExternalPush } from "../services/externalPush";
import { isAndroidDevice } from "../services/notificationDevice";
import { resolveScheduleSongs } from "../services/scheduleSongSync";
import { isPlannedSpecial, plannedSongLabel } from "../services/plannedSong";

const currentMonth = () => todayString().slice(0, 7);
const formatRemaining = (schedule, now = new Date()) => {
  const start = getScheduleStartDate(schedule);
  if (!start) return "--";
  const diff = start.getTime() - now.getTime();
  if (diff <= 0) {
    const end = getEstimatedServiceEndDate(schedule);
    return end && end.getTime() > now.getTime() ? "En curso" : "Finalizado";
  }
  const dayMs = 24 * 60 * 60 * 1000;
  if (diff >= dayMs) {
    const days = Math.ceil(diff / dayMs);
    return `${days} ${days === 1 ? "día" : "días"}`;
  }
  const hours = Math.floor(diff / (60 * 60 * 1000));
  const minutes = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
  const seconds = Math.floor((diff % (60 * 1000)) / 1000);
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
};

const getMonthlyTopSongs = (schedules = []) => {
  const month = currentMonth();
  const today = todayString();
  const counts = new Map();
  (Array.isArray(schedules) ? schedules : [])
    .filter((schedule) => isCountableSchedule(schedule) && schedule?.date?.startsWith(month) && schedule.date <= today)
    .forEach((schedule) => {
      (schedule.songs || []).forEach((entry) => {
        const key = entry.songId || entry.titleSnapshot;
        if (!key) return;
        const current = counts.get(key) || { title: entry.titleSnapshot || "Canto", count: 0 };
        current.count += 1;
        counts.set(key, current);
      });
    });

  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 3);
};

const plannedTypeMatchesSchedule = (plannedType = "", schedule = {}) => {
  const type = normalizeSearchText(schedule.serviceType || schedule.serviceLabel || schedule.type || "");
  if (plannedType === "domingo_am") return type.includes("domingo") && (type.includes("manana") || type.includes("am"));
  if (plannedType === "domingo_pm") return type.includes("domingo") && (type.includes("tarde") || type.includes("pm"));
  if (plannedType === "miercoles") return type.includes("miercoles");
  if (plannedType === "especial") return Boolean(schedule.isSpecialService) || type.includes("especial");
  return true;
};

const getPlannedSongPreview = (planned, songs, schedules, now) => {
  const song = songs.find((item) => item.id === planned.songId)
    || (!isPlannedSpecial(planned)
      ? songs.find((item) => normalizeSearchText(item.title) === normalizeSearchText(planned.songTitle || planned.title || ""))
      : null);
  const dateSchedules = schedules
    .filter((schedule) => schedule.date === planned.plannedDate && !schedule.deleted && schedule.active !== false)
    .sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
  const schedule = dateSchedules.find((item) => plannedTypeMatchesSchedule(planned.serviceType, item)) || dateSchedules[0] || null;
  const target = schedule ? getScheduleStartDate(schedule) : new Date(`${planned.plannedDate}T00:00:00`);
  const diff = Math.max(0, (target?.getTime?.() || now.getTime()) - now.getTime());
  const minuteMs = 60 * 1000;
  const hourMs = 60 * minuteMs;
  const dayMs = 24 * hourMs;
  const countdown = diff >= dayMs
    ? { value: Math.ceil(diff / dayMs), unit: Math.ceil(diff / dayMs) === 1 ? "día" : "días" }
    : diff >= hourMs
      ? { value: Math.ceil(diff / hourMs), unit: Math.ceil(diff / hourMs) === 1 ? "hora" : "horas" }
      : diff > 0
        ? { value: Math.max(1, Math.ceil(diff / minuteMs)), unit: Math.ceil(diff / minuteMs) === 1 ? "minuto" : "minutos" }
        : { value: 0, unit: "Hoy" };
  return { planned, song, schedule, countdown };
};

export function Dashboard() {
  const { canEdit, profile, saveUserPreferences } = useAuth();
  const { songs = [], schedules = [], plannedNewSongs = [], settings = {} } = useMusicData();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());
  const [pushPrompt, setPushPrompt] = useState({ checked: false, show: false, status: "" });
  const [activatingPushPrompt, setActivatingPushPrompt] = useState(false);
  const [showNotificationWizard, setShowNotificationWizard] = useState(false);
  const isViewer = profile?.role === "viewer";
  const upcoming = useMemo(() => getCurrentOrNextSchedule(schedules, now), [schedules, now]);
  const missingPdfLinks = songs.filter((song) => !getSongPdfUrl(song)).length;
  const keynotePending = songs.filter((song) => song.keynoteReviewStatus !== "completado").length;
  const monthTopSongs = getMonthlyTopSongs(schedules);
  const topDetail = monthTopSongs.length
    ? monthTopSongs.map((song) => `${song.title} (${song.count})`).join(", ")
    : "Sin datos este mes";
  const remaining = formatRemaining(upcoming, now);
  const upcomingSongs = useMemo(
    () => resolveScheduleSongs(upcoming, songs, settings.keyPreference || "sharps"),
    [songs, settings.keyPreference, upcoming]
  );
  const countdownActive = typeof remaining === "string" && remaining.includes(":");
  const plannedSongPreviews = useMemo(() => {
    const today = todayString();
    const candidates = plannedNewSongs
      .filter((item) => item.plannedDate >= today && !["estrenado", "cancelado", "pospuesto"].includes(normalizeSearchText(item.status || "")))
      .sort((left, right) => left.plannedDate.localeCompare(right.plannedDate));
    return [candidates.find((item) => !isPlannedSpecial(item)), candidates.find(isPlannedSpecial)]
      .filter(Boolean)
      .map((item) => getPlannedSongPreview(item, songs, schedules, now));
  }, [now, plannedNewSongs, schedules, songs]);
  const scheduleRoute = (schedule, fallbackDate = "") => {
    const base = profile?.role === "viewer" ? "/servicios" : "/programacion";
    if (schedule?.id) return `${base}?schedule=${schedule.id}`;
    return fallbackDate ? `${base}?date=${fallbackDate}` : base;
  };

  useEffect(() => {
    const intervalMs = countdownActive ? 1000 : 60000;
    const timer = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(timer);
  }, [countdownActive]);

  useEffect(() => {
    let cancelled = false;
    const checkPushRegistration = async () => {
      if (!profile?.uid) {
        setPushPrompt({ checked: true, show: false, status: "" });
        return;
      }
      const diagnostic = await diagnosePushNotifications(profile).catch(() => null);
      if (cancelled) return;
      const permissionGranted = typeof Notification !== "undefined" && Notification.permission === "granted";
      const deviceRegistered = Boolean(
        diagnostic?.tokenSaved
        || diagnostic?.tokenObtained
        || diagnostic?.tokenPath
        || diagnostic?.firestoreWrite === "permitida"
        || diagnostic?.firestoreWrite === "token existente"
      );
      if (permissionGranted) {
        ensurePushBroadcastSubscription(profile).catch(() => undefined);
      }
      setPushPrompt({ checked: true, show: !(permissionGranted && deviceRegistered), status: "" });
    };
    checkPushRegistration();
    return () => {
      cancelled = true;
    };
  }, [profile?.uid]);

  const completePushActivation = async () => {
    setActivatingPushPrompt(true);
    try {
      const result = await enablePushNotificationsForUser(profile);
      const permissionAccepted = result.browserPermission === "granted" || (typeof Notification !== "undefined" && Notification.permission === "granted");
      const registered = Boolean(
        result.supported
        && (result.tokenObtained || result.tokenPath || result.firestoreWrite === "permitida" || result.firestoreWrite === "token existente")
      );
      if (permissionAccepted || registered) {
        await saveUserPreferences?.({
          dismissedPushPromptByUser: false,
          wantsPushNotifications: true,
          pushNotificationsEnabled: registered,
          pushNotificationsEnabledAt: new Date().toISOString()
        });
      }
      setPushPrompt({
        checked: true,
        show: !(permissionAccepted && registered),
        status: result.reason || (registered ? "Notificaciones activadas en este dispositivo." : "No se pudieron activar las notificaciones.")
      });
      return result;
    } catch (error) {
      const message = error?.message || "No se pudieron activar las notificaciones.";
      setPushPrompt({ checked: true, show: true, status: message });
      return { supported: false, reason: message, error: message };
    } finally {
      setActivatingPushPrompt(false);
    }
  };

  const activatePushFromPrompt = () => {
    if (isAndroidDevice()) {
      setShowNotificationWizard(true);
      return;
    }
    completePushActivation();
  };

  const sendSelfTest = async () => {
    if (!isPushBackendConfigured()) return { ok: false, error: "El backend push no está configurado." };
    const tokenResult = await getCurrentPushTokenForUser(profile);
    if (!tokenResult.supported || !tokenResult.token) return tokenResult;
    return sendExternalPush({
      mode: "self_test",
      type: "other",
      title: "Prueba de Roca Eterna Música",
      body: "Este dispositivo ya puede recibir notificaciones.",
      url: "/#/",
      token: tokenResult.token,
      tokenId: tokenResult.tokenId,
      notificationId: `dashboard-self-test-${Date.now()}`
    }, { kind: "test" });
  };

  const dismissPushPrompt = () => {
    setPushPrompt({ checked: true, show: false, status: "" });
  };

  return (
    <div className="space-y-6">
      <AndroidNotificationPermissionWizard
        open={showNotificationWizard}
        onClose={() => setShowNotificationWizard(false)}
        onActivate={completePushActivation}
        onTest={sendSelfTest}
        isWorking={activatingPushPrompt}
      />
      {pushPrompt.checked && pushPrompt.show ? (
        <Card className="border-brass/25 bg-brass/10">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brass text-white">
                <BellRing className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-ink">Recibir novedades</h2>
                <p className="mt-1 text-sm leading-6 text-ink/62">Podemos avisarte cuando haya una nueva programación, cambios importantes o un canto nuevo por preparar.</p>
                {pushPrompt.status ? <p className="mt-2 text-sm font-semibold text-brass">{pushPrompt.status}</p> : null}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button isLoading={activatingPushPrompt} disabled={activatingPushPrompt} onClick={activatePushFromPrompt}>Activar notificaciones</Button>
              <Button variant="subtle" onClick={dismissPushPrompt}>Ahora no</Button>
            </div>
          </div>
        </Card>
      ) : null}

      {plannedSongPreviews.map(({ planned, song, schedule, countdown }) => {
        const special = isPlannedSpecial(planned);
        const label = plannedSongLabel(planned);
        const servicePath = scheduleRoute(special ? null : schedule, planned.plannedDate);
        const songPath = song?.id && !special ? `/repertorio/${song.id}` : servicePath;
        const pdfUrl = song ? getSongPdfUrl(song) : "";
        const Icon = special ? Sparkles : Music2;
        return (
        <Card
          key={planned.id}
          className={`cursor-pointer overflow-hidden p-0 dark:bg-zinc-900 ${special ? "border-violet-500/30 bg-violet-500/5" : "border-brass/30 bg-brass/10"}`}
          role="link"
          tabIndex={0}
          onClick={() => navigate(songPath)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              navigate(songPath);
            }
          }}
        >
          <div className="grid md:grid-cols-[180px_minmax(0,1fr)]">
            <button
              type="button"
              className={`flex items-center justify-center px-5 py-6 text-center text-white ${special ? "bg-violet-700" : "bg-brass"}`}
              onClick={(event) => {
                event.stopPropagation();
                navigate(servicePath);
              }}
            >
              <div>
                <Icon className="mx-auto h-7 w-7" />
                <p className="mt-2 text-xs font-black uppercase tracking-wide">{label}</p>
                <p className="mt-1 text-4xl font-black">{countdown.value}</p>
                <p className="text-sm font-bold">{countdown.unit}</p>
              </div>
            </button>
            <div className="p-5">
              <p className="text-xs font-black uppercase tracking-wide text-ink/65">
                {formatDate(planned.plannedDate)}
              </p>
              <h2 className="mt-2 text-2xl font-black text-ink">{song?.title || planned.songTitle || label}</h2>
              {song?.artistOrSource ? <p className="mt-1 text-sm text-ink/58">{song.artistOrSource}</p> : null}
              <div className="mt-4 flex flex-wrap gap-2" onClick={(event) => event.stopPropagation()}>
                {pdfUrl ? (
                  <a className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-ink/10 bg-white px-4 py-2 text-sm font-semibold text-ink hover:border-ink/25 dark:bg-white/10" href={pdfUrl} target="_blank" rel="noreferrer">
                    PDF <ExternalLink className="h-4 w-4" />
                  </a>
                ) : null}
                <SongExternalLinks
                  youtubeUrl={getSongYoutubeUrl(song)}
                  spotifyUrl={getSongSpotifyUrl(song)}
                  songTitle={song?.title || planned.songTitle}
                />
              </div>
            </div>
          </div>
        </Card>
        );
      })}

      <section className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <Card
          className={`relative overflow-hidden bg-ink p-6 text-white ${upcoming ? "cursor-pointer" : ""}`}
          role={upcoming ? "link" : undefined}
          tabIndex={upcoming ? 0 : undefined}
          onClick={() => upcoming && navigate(scheduleRoute(upcoming))}
          onKeyDown={(event) => {
            if (upcoming && (event.key === "Enter" || event.key === " ")) navigate(scheduleRoute(upcoming));
          }}
        >
          <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full border border-white/10" />
          <div className="relative z-10">
            <p className="text-sm font-semibold uppercase tracking-wide text-brass">{upcoming ? getServiceDisplayLabel(upcoming) : "Próximo servicio"}</p>
            <h2 className="mt-3 text-3xl font-bold tracking-normal md:text-4xl">
              {upcoming ? formatDate(upcoming.date) : "Sin próxima programación."}
            </h2>
            {upcoming ? (
              <div className="mt-5 grid gap-3 text-sm text-white/72 sm:grid-cols-3">
                <span className="rounded-2xl bg-white/8 p-3">Servicio: {getServiceDisplayLabel(upcoming)}</span>
                <span className="rounded-2xl bg-white/8 p-3">Hora: {upcoming.time || "Sin hora"}</span>
                <span className="rounded-2xl bg-white/8 p-3">Líder de adoración: {upcoming.leader || "Pendiente"}</span>
              </div>
            ) : null}
            {upcoming?.generalNotes ? (
              <p className="mt-5 max-w-3xl text-sm leading-6 text-white/62">{upcoming.generalNotes}</p>
            ) : !upcoming ? (
              <p className="mt-5 max-w-3xl text-sm leading-6 text-white/62">No hay programación próxima registrada.</p>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-3" onClick={(event) => event.stopPropagation()}>
              {upcoming && <Link className="inline-flex items-center rounded-xl bg-white/15 px-4 py-3 text-sm font-bold" to={(canEdit ? "/musicos" : "/servicios") + "?schedule=" + encodeURIComponent(upcoming.id)}>Preparar servicio</Link>}
              <Listen songs={upcomingSongs} />
              {canEdit ? (
                <Link to="/repertorio">
                  <Button variant="light">
                    <ListPlus className="h-4 w-4" />
                    Agregar canto
                  </Button>
                </Link>
              ) : null}
              <Link to={canEdit ? "/programacion" : "/servicios"}>
                <Button variant="darkSubtle">
                  <CalendarPlus className="h-4 w-4" />
                  {canEdit ? "Nueva programación" : "Todos los servicios"}
                </Button>
              </Link>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-ink/55">Tiempo restante</p>
              <p className="mt-2 text-5xl font-bold text-ink">{remaining}</p>
            </div>
            <div className="rounded-3xl bg-brass/12 p-4 text-brass">
              <Clock className="h-8 w-8" />
            </div>
          </div>
          <div className="mt-6 space-y-3">
            {upcomingSongs.map((song) => (
                <div key={`${song.songId || song.title}-${song.index}`} className="flex items-center justify-between rounded-2xl bg-ink/5 p-3">
                  <div className="min-w-0">
                    {song.songId ? (
                      <Link className="font-semibold text-ink hover:text-brass" to={`/repertorio/${song.songId}`}>
                        {song.index}. {song.title}
                      </Link>
                    ) : (
                      <p className="font-semibold text-ink">{song.index}. {song.title}</p>
                    )}
                    {song.artistOrSource ? <p className="text-xs font-semibold text-ink/45">{song.artistOrSource}</p> : null}
                    <p className="text-sm text-ink/55">{song.notes || "Sin notas"}</p>
                  </div>
                  <span className="ml-3 shrink-0 rounded-xl bg-white px-3 py-1 text-sm font-bold text-ink dark:bg-white/10 dark:text-white">{song.keyWithCapo || song.mainKey || "--"}</span>
                </div>
              ))}
          </div>
        </Card>
      </section>

      {!isViewer ? (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={Music2} label="Cantos en repertorio" value={songs.length} detail="Disponibles para programar" />
          <StatCard icon={FileClock} label="Faltan links de PDF" value={missingPdfLinks} detail="Cantos sin PDF principal registrado" delay={0.05} />
          <StatCard icon={Sparkles} label="Revisión Keynote pendiente" value={keynotePending} detail="Cantos sin Keynote completado" delay={0.1} />
          <StatCard icon={RotateCcw} label="Más usados este mes" value={monthTopSongs[0]?.count || "--"} detail={topDetail} delay={0.15} />
        </section>
      ) : null}
    </div>
  );
}
