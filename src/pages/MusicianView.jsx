import { Rehearsal } from "../components/practice/Rehearsal";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Listen } from "../components/ui/Listen";
import { pdf } from "@react-pdf/renderer";
import { ArrowDown, ArrowRightLeft, ArrowUp, CalendarDays, ChevronLeft, ChevronRight, Download, ExternalLink, Eye, FileStack, FileText, Headphones, Maximize2, Minimize2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { Field, Input, Select, Textarea } from "../components/ui/Field";
import { Modal } from "../components/ui/Modal";
import { PlannedSongBadge } from "../components/ui/PlannedSongBadge";
import { SortableList, SortableHandle } from "../components/ui/SortableList";
import { RecommendationCard } from "../components/smart/RecommendationCard";
import { ScoreBadge } from "../components/smart/ScoreBadge";
import { ServiceReviewPanel } from "../components/smart/ServiceReviewPanel";
import { SongFollowUpNotice } from "../components/smart/SongFollowUpNotice";
import { SongCoverBackdrop, SongCoverImage, songCoverAccentStyle } from "../components/song/SongCoverArtwork";
import { SongNameLink } from "../components/ui/SongNameLink";
import { SongExternalLinks } from "../components/ui/SongExternalLinks";
import { VocalPracticeDialog } from "../components/practice/VocalPracticeDialog";
import { useAuth } from "../hooks/useAuth";
import { useMusicData } from "../hooks/useMusicData";
import { formatDate, getCurrentOrNextSchedule, todayString } from "../services/dateUtils";
import { isPlannedSpecial, plannedServiceLabel, plannedSongStatusLabel } from "../services/plannedSong";
import { ServiceSheetDocument, buildServiceSongs, getServiceDisplayLabel, getServiceFileName } from "../services/serviceSheetPdf";
import { downloadBlob, getSongPdfSource, mergePdfFiles, mergeServiceLocalPdfs } from "../services/mergeServicePdfs";
import { getOutstandingSongFollowUps, getReplacementCandidates, reviewServiceSchedule } from "../services/smartRecommendations";
import { canUseVocalPractice, shouldShowMusicalKeyForUser } from "../services/memberPresentation";
import { cleanupExpiredTemporaryServicePdfs, deleteTemporaryServicePdf, getTemporaryServicePdf, saveTemporaryServicePdf } from "../services/temporaryServicePdfStore";
import {
  SPECIAL_PROGRAM_TYPES,
  SPECIAL_SONG_POSITIONS,
  SpecialProgramDocument,
  buildSpecialProgramFromSchedule,
  emptySpecialProgramItem,
  getSpecialProgramTypeDefaultColor,
  isSpecialService,
  normalizeSpecialProgramItems
} from "../services/specialProgramPdf";

const compactDate = (dateString) => {
  if (!dateString) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${dateString}T00:00:00`));
};

const selectorLabel = (schedule) => `${getServiceDisplayLabel(schedule)} · ${compactDate(schedule.date)} · ${schedule.time || "Sin hora"}`;

const linkButtonClass = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-ink shadow-soft ring-1 ring-ink/10 transition hover:bg-linen";

const toLocalDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const accentTextColor = (hex = "#b6945f") => {
  const match = String(hex).match(/^#([0-9a-f]{6})$/i);
  if (!match) return "#ffffff";
  const value = match[1];
  const channels = [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16) / 255);
  const luminance = channels.reduce((sum, channel, index) => {
    const linear = channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return sum + linear * [0.2126, 0.7152, 0.0722][index];
  }, 0);
  return luminance > 0.42 ? "#111111" : "#ffffff";
};

function getScheduledSongOptions(schedule = {}, songs = []) {
  return (schedule?.songs || []).map((entry, index) => {
    const fullSong = songs.find((song) => song.id === entry.songId);
    return {
      id: entry.songId || `${entry.titleSnapshot}-${index}`,
      songId: entry.songId || "",
      title: fullSong?.title || entry.titleSnapshot || "Canto",
      fullSong
    };
  });
}

function MusicianScheduleCalendar({ schedules, plannedNewSongs = [], selectedDate, onSelectDate }) {
  const [cursor, setCursor] = useState(() => new Date(`${selectedDate || todayString()}T00:00:00`));
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
  const byDate = schedules.reduce((acc, schedule) => {
    if (!schedule.date) return acc;
    acc[schedule.date] = acc[schedule.date] || [];
    acc[schedule.date].push(schedule);
    return acc;
  }, {});
  const plannedByDate = plannedNewSongs.reduce((acc, item) => {
    if (!item.plannedDate || item.status === "pospuesto") return acc;
    acc[item.plannedDate] = acc[item.plannedDate] || [];
    acc[item.plannedDate].push(item);
    return acc;
  }, {});
  const today = todayString();

  useEffect(() => {
    if (selectedDate) setCursor(new Date(`${selectedDate}T00:00:00`));
  }, [selectedDate]);

  return (
    <div className="rounded-3xl border border-ink/10 bg-white p-3 dark:border-white/10 dark:bg-white/5 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button variant="secondary" className="px-3" onClick={() => setCursor(new Date(year, month - 1, 1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <h4 className="text-sm font-bold capitalize text-ink">
          {new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric" }).format(cursor)}
        </h4>
        <Button variant="secondary" className="px-3" onClick={() => setCursor(new Date(year, month + 1, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wide text-ink/45 sm:gap-2">
        {["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"].map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 sm:gap-2">
        {days.map((day) => {
          const dateString = toLocalDateString(day);
          const count = byDate[dateString]?.length || 0;
          const planned = plannedByDate[dateString] || [];
          const specialCount = planned.filter(isPlannedSpecial).length;
          const newCount = planned.length - specialCount;
          const isCurrentMonth = day.getMonth() === month;
          const isSelected = selectedDate === dateString;
          const isToday = dateString === today && isCurrentMonth;
          const stateClasses = isSelected
            ? `border-brass bg-brass/10 ${isToday ? "ring-2 ring-brass/35" : ""}`
            : isToday
              ? "border-brass/70 bg-brass/5 hover:border-brass"
              : "border-ink/10 bg-white hover:border-brass/40 dark:border-white/10 dark:bg-ink/30";
          return (
            <button
              key={dateString}
              type="button"
              aria-current={isToday ? "date" : undefined}
              onClick={() => onSelectDate(dateString)}
              className={`min-h-14 rounded-xl border p-1 text-left transition sm:min-h-16 sm:p-1.5 ${stateClasses} ${isCurrentMonth ? "text-ink" : "text-ink/30"}`}
            >
              <span className="flex flex-col items-center justify-between gap-1 sm:flex-row">
                <span className="text-xs font-bold sm:text-sm">{day.getDate()}</span>
                {isToday ? <span className="rounded-full bg-brass/15 px-1 py-0.5 text-[8px] font-bold leading-none text-brass sm:text-[9px]">Hoy</span> : null}
              </span>
              {count ? (
                <span className="mt-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[9px] font-bold text-white dark:bg-white dark:text-ink sm:h-5 sm:min-w-5 sm:text-[10px]">
                  {count}
                </span>
              ) : null}
              {planned.length ? (
                <span className="mt-1 flex flex-wrap gap-0.5">
                  {newCount ? <PlannedSongBadge count={newCount} /> : null}
                  {specialCount ? <PlannedSongBadge item={{ kind: "special" }} count={specialCount} /> : null}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MusicianView({ mediaMode = false }) {
  const { isAdmin, canEdit, profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isViewer = profile?.role === "viewer";
  const { schedules, songs, settings, plannedNewSongs = [], replaceScheduleSong, saveSchedule, useLocal } = useMusicData();
  const selectionStorageKey = `roca-eterna-service-selection:${mediaMode ? "services" : "musicians"}:${profile?.uid || profile?.role || "user"}`;
  const savedSelection = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(selectionStorageKey) || "null") || {};
    } catch {
      return {};
    }
  })();
  const [selectedId, setSelectedId] = useState(() => searchParams.get("schedule") || savedSelection.scheduleId || "");
  const [focusMode, setFocusMode] = useState(false);
  const [sheetUrl, setSheetUrl] = useState("");
  const [printingSheet, setPrintingSheet] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [showSheet, setShowSheet] = useState(false);
  const [showServicePdfs, setShowServicePdfs] = useState(false);
  const [showLocalMerge, setShowLocalMerge] = useState(false);
  const [showSpecialProgramEditor, setShowSpecialProgramEditor] = useState(false);
  const [activePdfIndex, setActivePdfIndex] = useState(0);
  const [localFiles, setLocalFiles] = useState([]);
  const [mergeResult, setMergeResult] = useState(null);
  const [replaceTarget, setReplaceTarget] = useState(null);
  const [isMergingLocalFiles, setIsMergingLocalFiles] = useState(false);
  const [isMergingServiceLocal, setIsMergingServiceLocal] = useState(false);
  const [temporaryMergedPdf, setTemporaryMergedPdf] = useState(null);
  const [temporaryMergedPdfUrl, setTemporaryMergedPdfUrl] = useState("");
  const [programDraft, setProgramDraft] = useState([]);
  const [serviceReviewOpen, setServiceReviewOpen] = useState(false);
  const [pickerExpanded, setSchedulePickerOpen] = useState(null);
  const [emptyDateSelected, setEmptyDateSelected] = useState(() => savedSelection.emptyDateSelected === true);
  const [practiceSong, setPracticeSong] = useState(null);
  const selectedServiceRef = useRef(null);
  const today = todayString();
  const [pickerDate, setPickerDate] = useState(() => searchParams.get("date") || savedSelection.date || today);
  const showMusicalKey = shouldShowMusicalKeyForUser(profile);
  const showVocalPractice = canUseVocalPractice(profile);
  const accentColor = profile?.accentColor || "#b6945f";
  const filterByArtist = (artist) => {
    const value = String(artist || "").trim();
    if (!value) return;
    navigate(`/repertorio?artist=${encodeURIComponent(value)}`);
  };

  const scheduleOptions = useMemo(() => {
    const upcoming = schedules.filter((schedule) => schedule.date >= today).sort((a, b) => `${a.date}${a.time || ""}`.localeCompare(`${b.date}${b.time || ""}`));
    const recent = schedules.filter((schedule) => schedule.date < today).sort((a, b) => `${b.date}${b.time || ""}`.localeCompare(`${a.date}${a.time || ""}`)).slice(0, 5);
    return [...upcoming, ...recent];
  }, [schedules, today]);

  useEffect(() => {
    const requestedScheduleId = searchParams.get("schedule");
    if (requestedScheduleId && schedules.some((schedule) => schedule.id === requestedScheduleId)) {
      setSelectedId(requestedScheduleId);
      setEmptyDateSelected(false);
      return;
    }
    const requestedDate = searchParams.get("date");
    if (requestedDate) {
      setPickerDate(requestedDate);
      const firstSchedule = schedules
        .filter((schedule) => schedule.date === requestedDate)
        .sort((a, b) => `${a.time || ""}`.localeCompare(`${b.time || ""}`))[0];
      setSelectedId(firstSchedule?.id || "");
      setEmptyDateSelected(!firstSchedule);
      return;
    }
    if (!selectedId && !emptyDateSelected) {
      const preferred = getCurrentOrNextSchedule(schedules) || scheduleOptions[0];
      if (preferred?.id) {
        setSelectedId(preferred.id);
        setEmptyDateSelected(false);
      }
    }
  }, [emptyDateSelected, scheduleOptions, schedules, searchParams, selectedId]);

  useEffect(() => {
    sessionStorage.setItem(selectionStorageKey, JSON.stringify({
      scheduleId: selectedId,
      date: pickerDate,
      emptyDateSelected
    }));
  }, [emptyDateSelected, pickerDate, selectedId, selectionStorageKey]);

  useEffect(() => {
    document.documentElement.classList.toggle("musician-focus", focusMode);
    const onKeyDown = (event) => {
      if (event.key === "Escape") setFocusMode(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.documentElement.classList.remove("musician-focus");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [focusMode]);

  useEffect(() => () => {
    if (sheetUrl) URL.revokeObjectURL(sheetUrl);
  }, [sheetUrl]);

  const selectedSchedule = schedules.find((schedule) => schedule.id === selectedId) || (!mediaMode || !emptyDateSelected ? scheduleOptions[0] : null);
  const daySchedules = useMemo(
    () => schedules.filter((schedule) => schedule.date === pickerDate).sort((a, b) => `${a.time || ""}`.localeCompare(`${b.time || ""}`)),
    [pickerDate, schedules]
  );
  const dayPlannedNewSongs = useMemo(
    () => plannedNewSongs
      .filter((item) => item.plannedDate === pickerDate && item.status !== "pospuesto")
      .sort((a, b) => `${a.songTitle || ""}`.localeCompare(`${b.songTitle || ""}`, "es")),
    [pickerDate, plannedNewSongs]
  );
  const schedulePickerOpen = pickerExpanded ?? (!selectedSchedule || (mediaMode && dayPlannedNewSongs.length > 0));
  const selectPickerDate = (dateString) => {
    setPickerDate(dateString);
    if (!mediaMode) return;
    const firstSchedule = schedules
      .filter((schedule) => schedule.date === dateString)
      .sort((a, b) => `${a.time || ""}`.localeCompare(`${b.time || ""}`))[0];
    setSelectedId(firstSchedule?.id || "");
    setEmptyDateSelected(!firstSchedule);
    const next = new URLSearchParams(searchParams);
    next.set("date", dateString);
    if (firstSchedule?.id) next.set("schedule", firstSchedule.id);
    else next.delete("schedule");
    setSearchParams(next, { replace: true });
    setActivePdfIndex(0);
    if (!firstSchedule) {
      setShowServicePdfs(false);
      setShowLocalMerge(false);
      setShowSpecialProgramEditor(false);
      setReplaceTarget(null);
      setMergeResult(null);
      setTemporaryMergedPdf(null);
      setTemporaryMergedPdfUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return "";
      });
    }
  };
  const nextSchedule = getCurrentOrNextSchedule(schedules) || scheduleOptions[0];

  useEffect(() => {
    if (selectedSchedule?.date && !emptyDateSelected) setPickerDate(selectedSchedule.date);
  }, [emptyDateSelected, selectedSchedule?.date]);

  const serviceSongs = useMemo(
    () => buildServiceSongs(selectedSchedule, songs, settings.keyPreference || "sharps"),
    [selectedSchedule, songs, settings.keyPreference]
  );
  const downloadServiceSheet = async () => {
    setPrintingSheet(true);
    setSheetError("");
    try {
      const blob = await pdf(<ServiceSheetDocument schedule={selectedSchedule} songs={songs} settings={settings}/>).toBlob();
      downloadBlob(blob, "Hoja - " + getServiceFileName(selectedSchedule));
    } catch {
      setSheetError("No se pudo generar la hoja del servicio. Vuelve a intentarlo.");
    } finally {
      setPrintingSheet(false);
    }
  };
  const activePdfSong = serviceSongs[activePdfIndex] || serviceSongs[0];
  useEffect(() => {
    if (!showServicePdfs) return;
    const change = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("select,input,textarea,[contenteditable]")) return;
      const step = ["ArrowRight","PageDown"].includes(event.key) ? 1 : ["ArrowLeft","PageUp"].includes(event.key) ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      setActivePdfIndex(i => Math.max(0, Math.min(serviceSongs.length - 1, i + step)));
    };
    window.addEventListener("keydown", change);
    return () => window.removeEventListener("keydown", change);
  }, [showServicePdfs, serviceSongs.length]);
  useEffect(() => {
    if (!focusMode || !navigator.wakeLock) return;
    let lock, disposed = false;
    const keepAwake = async () => {
      if (document.hidden || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (disposed) await next.release();
        else lock = next;
      } catch { /* El sistema puede limitar esta función por batería. */ }
    };
    keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => { disposed = true; document.removeEventListener("visibilitychange", keepAwake); lock?.release().catch(() => {}); };
  }, [focusMode]);
  const selectedIsSpecial = selectedSchedule ? isSpecialService(selectedSchedule) : false;
  const scheduledProgramSongs = useMemo(() => getScheduledSongOptions(selectedSchedule, songs), [selectedSchedule, songs]);
  const specialProgramExists = normalizeSpecialProgramItems(selectedSchedule?.specialProgram || []).length > 0;
  const serviceReview = useMemo(
    () => selectedSchedule ? reviewServiceSchedule(selectedSchedule, songs, schedules) : null,
    [schedules, selectedSchedule, songs]
  );

  useEffect(() => {
    cleanupExpiredTemporaryServicePdfs().catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!selectedSchedule?.id) {
      setTemporaryMergedPdf(null);
      setTemporaryMergedPdfUrl("");
      return undefined;
    }
    getTemporaryServicePdf(selectedSchedule.id)
      .then((record) => {
        if (cancelled) return;
        setTemporaryMergedPdf(record);
        setTemporaryMergedPdfUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return record?.blob ? URL.createObjectURL(record.blob) : "";
        });
      })
      .catch(() => {
        if (!cancelled) setTemporaryMergedPdf(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSchedule?.id]);

  useEffect(() => () => {
    if (temporaryMergedPdfUrl) URL.revokeObjectURL(temporaryMergedPdfUrl);
  }, [temporaryMergedPdfUrl]);

  const replacementSuggestions = useMemo(() => {
    if (!replaceTarget) return [];
    return getReplacementCandidates(replaceTarget.full || {}, songs, schedules, selectedSchedule).slice(0, 20);
  }, [replaceTarget, schedules, selectedSchedule, songs]);
  const bestReplacementSuggestion = replacementSuggestions[0] || null;
  const alternateReplacementSuggestions = bestReplacementSuggestion ? replacementSuggestions.slice(1) : replacementSuggestions;

  const enterFocusMode = async () => {
    setFocusMode(true);
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      // El modo enfocado visual queda activo aunque el navegador no permita Fullscreen API.
    }
  };

  const exitFocusMode = async () => {
    setFocusMode(false);
    if (document.fullscreenElement) await document.exitFullscreen?.();
  };

  const viewSpecialProgram = async () => {
    if (!selectedSchedule) return;
    const blob = await pdf(<SpecialProgramDocument schedule={selectedSchedule} songs={songs} settings={settings} />).toBlob();
    if (sheetUrl) URL.revokeObjectURL(sheetUrl);
    setSheetUrl(URL.createObjectURL(blob));
    setShowSheet(true);
  };

  const addLocalFiles = (files) => {
    const nextFiles = [...files].filter((file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    setLocalFiles((current) => [
      ...current,
      ...nextFiles.map((file) => ({ id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2)}`, file }))
    ]);
  };

  const moveLocalFile = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= localFiles.length) return;
    setLocalFiles((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const mergeLocalFiles = async () => {
    if (!localFiles.length) return;
    setIsMergingLocalFiles(true);
    try {
      const blob = await mergePdfFiles(localFiles.map((item) => item.file));
      downloadBlob(blob, getServiceFileName(selectedSchedule));
      setShowLocalMerge(false);
    } finally {
      setIsMergingLocalFiles(false);
    }
  };

  const storeMergedServicePdf = async (result) => {
    if (!selectedSchedule?.id || !result?.blob) return null;
    const record = await saveTemporaryServicePdf({
      scheduleId: selectedSchedule.id,
      serviceTitle: getServiceDisplayLabel(selectedSchedule),
      serviceDate: selectedSchedule.date || "",
      generatedAt: new Date().toISOString(),
      fileName: result.fileName || getServiceFileName(selectedSchedule),
      blob: result.blob,
      included: result.included || [],
      omitted: result.omitted || []
    });
    setTemporaryMergedPdf(record);
    setTemporaryMergedPdfUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(record.blob);
    });
    return record;
  };

  const mergeServiceFromPublicPdfs = async () => {
    setIsMergingServiceLocal(true);
    try {
      const result = await mergeServiceLocalPdfs(selectedSchedule, songs, settings.keyPreference || "sharps");
      if (result.blob) await storeMergedServicePdf(result);
      if (result.omitted.length) {
        setMergeResult(result);
      } else if (result.blob) {
        downloadBlob(result.blob, result.fileName);
      } else {
        setMergeResult(result);
      }
    } finally {
      setIsMergingServiceLocal(false);
    }
  };

  const openTemporaryMergedPdf = () => {
    if (!temporaryMergedPdfUrl) return;
    window.open(temporaryMergedPdfUrl, "_blank", "noopener,noreferrer");
  };

  const downloadTemporaryMergedPdf = () => {
    if (!temporaryMergedPdf?.blob) return;
    downloadBlob(temporaryMergedPdf.blob, temporaryMergedPdf.fileName || getServiceFileName(selectedSchedule));
  };

  const deleteTemporaryMergedPdf = async () => {
    if (!selectedSchedule?.id) return;
    await deleteTemporaryServicePdf(selectedSchedule.id);
    setTemporaryMergedPdf(null);
    setTemporaryMergedPdfUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return "";
    });
  };

  const openSpecialProgramEditor = () => {
    const items = normalizeSpecialProgramItems(selectedSchedule?.specialProgram || []);
    setProgramDraft(items.length ? items : buildSpecialProgramFromSchedule(selectedSchedule));
    setShowSpecialProgramEditor(true);
  };

  const updateProgramItem = (index, field, value) => {
    setProgramDraft((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      const next = { ...item, [field]: value };
      if (field === "type") {
        const previousDefaultColor = getSpecialProgramTypeDefaultColor(item.type);
        const usesDefaultColor = !item.categoryColor || item.categoryColor.toLowerCase() === previousDefaultColor.toLowerCase();
        if (usesDefaultColor) next.categoryColor = getSpecialProgramTypeDefaultColor(value);
      }
      if (field === "songId" && value) {
        const option = getScheduledSongOptions(selectedSchedule, songs).find((entry) => entry.songId === value);
        const song = songs.find((entry) => entry.id === value);
        if (option || song) next.title = option?.title || song?.title || next.title;
      }
      return next;
    }));
  };

  const addProgramItem = () => {
    setProgramDraft((current) => [...current, emptySpecialProgramItem(current.length + 1)]);
  };

  const removeProgramItem = (index) => {
    setProgramDraft((current) => normalizeSpecialProgramItems(current.filter((_, itemIndex) => itemIndex !== index)));
  };

  const moveProgramItem = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= programDraft.length) return;
    setProgramDraft((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return normalizeSpecialProgramItems(next);
    });
  };

  const saveSpecialProgram = async () => {
    if (!selectedSchedule) return;
    await saveSchedule({
      ...selectedSchedule,
      isSpecialService: true,
      specialProgram: normalizeSpecialProgramItems(programDraft).filter((item) => item.title || item.type || item.notes || item.songId)
    });
    setShowSpecialProgramEditor(false);
  };

  const confirmReplacement = async (candidate) => {
    if (!replaceTarget || !selectedSchedule) return;
    if (!confirm(`¿Sustituir este canto en la programación?\n\n${replaceTarget.title} -> ${candidate.title}`)) return;
    await replaceScheduleSong(selectedSchedule.id, replaceTarget.entry, candidate);
    setReplaceTarget(null);
  };

  const selectNextSchedule = () => {
    const next = getCurrentOrNextSchedule(schedules);
    if (!next?.id) {
      alert("No hay próxima programación registrada.");
      return;
    }
    setSelectedId(next.id);
    setEmptyDateSelected(false);
    if (next.date) setPickerDate(next.date);
    const params = new URLSearchParams(searchParams);
    params.set("schedule", next.id);
    if (next.date) params.set("date", next.date);
    setSearchParams(params, { replace: true });
    requestAnimationFrame(() => selectedServiceRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }));
  };

  if (!scheduleOptions.length && !mediaMode) {
    return <EmptyState title="No hay programaciones" text="Cuando exista una programación, aparecerá aquí en una vista limpia para ensayo." />;
  }

  return (
    <div className={`space-y-5 ${focusMode ? "mx-auto max-w-none" : ""}`}>
      {selectedSchedule ? (
      <div ref={selectedServiceRef}>
      <Card className="bg-ink bg-gradient-to-r from-[#163638] to-[#245653] text-white">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold">{getServiceDisplayLabel(selectedSchedule)}</h2>
            <p className="mt-2 text-white/60">
              {formatDate(selectedSchedule?.date)} · {selectedSchedule?.time || "Sin hora"} · {selectedSchedule?.leader || "Líder de adoración pendiente"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Rehearsal key={selectionStorageKey + selectedSchedule.id} storageKey={selectionStorageKey + ":practice:" + selectedSchedule.id}
              songs={serviceSongs} showKey={showMusicalKey} service={getServiceDisplayLabel(selectedSchedule) + " · " + formatDate(selectedSchedule.date)} />
            {nextSchedule && nextSchedule.id !== selectedSchedule.id ? (
              <Button variant="light" onClick={selectNextSchedule}>
                Próxima programación
              </Button>
            ) : null}
            <Button variant="darkSubtle" onClick={() => { setSchedulePickerOpen(true); selectPickerDate(today); }}>
              Hoy
            </Button>
            <Listen songs={serviceSongs} />
            {focusMode ? (
              <Button variant="light" onClick={exitFocusMode}>
                <Minimize2 className="h-4 w-4" />
                Salir
              </Button>
            ) : (
              <Button variant="light" onClick={enterFocusMode}>
                <Maximize2 className="h-4 w-4" />
                Pantalla completa
              </Button>
            )}
          </div>        </div>
      </Card>
      </div>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-brass" />
            <div>
              <h3 className="font-bold text-ink">Cambiar servicio</h3>
            </div>
          </div>
          <Button variant="subtle" aria-expanded={schedulePickerOpen} onClick={() => setSchedulePickerOpen(!schedulePickerOpen)}>
            {schedulePickerOpen ? "Ocultar calendario" : "Seleccionar otro servicio"}
          </Button>
        </div>
        {schedulePickerOpen ? <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_360px]">
          <MusicianScheduleCalendar schedules={schedules} plannedNewSongs={mediaMode ? plannedNewSongs : []} selectedDate={pickerDate} onSelectDate={selectPickerDate} />
          <div className="space-y-3">
            {daySchedules.length ? daySchedules.map((schedule) => (
              <button
                key={schedule.id}
                type="button"
                onClick={() => {
                  setSelectedId(schedule.id);
                  setEmptyDateSelected(false);
                  const next = new URLSearchParams(searchParams);
                  next.set("schedule", schedule.id);
                  if (schedule.date) next.set("date", schedule.date);
                  setSearchParams(next, { replace: true });
                }}
                className={`w-full rounded-2xl border p-3 text-left transition ${selectedSchedule?.id === schedule.id ? "border-brass bg-brass/10" : "border-ink/10 bg-white hover:border-brass/40 dark:border-white/10 dark:bg-white/5"}`}
              >
                <p className="font-bold text-ink">{getServiceDisplayLabel(schedule)}</p>
                <p className="mt-1 text-sm text-ink/55">{schedule.time || "Sin hora"} · {schedule.leader || "Sin líder de adoración"} · {(schedule.songs || []).length} cantos</p>
              </button>
            )) : (
              <p className="rounded-2xl bg-ink/5 p-4 text-sm text-ink/55">No hay programaciones en este día.</p>
            )}
            {mediaMode && dayPlannedNewSongs.length ? (
              <div className="border-t border-ink/10 pt-3">
                <p className="text-xs font-black uppercase tracking-wide text-ink/55">Cantos nuevos y especiales</p>
                <div className="mt-2 space-y-2">
                  {dayPlannedNewSongs.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-ink/10 bg-ink/5 p-3">
                      <PlannedSongBadge item={item} />
                      <p className="mt-1 font-bold text-ink">{songs.find((song) => song.id === item.songId)?.title || item.songTitle}</p>
                      <p className="mt-1 text-xs font-semibold text-ink/55">{plannedServiceLabel(item.serviceType)} · {plannedSongStatusLabel(item)}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div> : null}
        {!selectedSchedule ? (
          <div className="mt-4 rounded-2xl border border-ink/10 bg-ink/5 p-4 text-sm font-semibold text-ink/60">
            No hay programación para el día seleccionado.
          </div>
        ) : null}
        {selectedSchedule ? (
          <>
        {serviceReview && !isViewer ? (
          <div className="mt-4">
            <ServiceReviewPanel review={serviceReview} compact interactive open={serviceReviewOpen} onToggle={() => setServiceReviewOpen((current) => !current)} />
          </div>
        ) : null}
        <details className="mt-4 border-t border-ink/10 pt-3 dark:border-white/10">
          <summary className="cursor-pointer py-1 text-sm font-semibold text-ink">Documentos del servicio · {serviceSongs.filter(s => s.pdfUrl).length}/{serviceSongs.length} PDF</summary>
          {canEdit && <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={downloadServiceSheet} isLoading={printingSheet}><FileText size={16}/>Descargar hoja del servicio</Button>
            <span className="text-sm text-ink/65">Orden, tonos, notas y enlaces</span>
            {sheetError && <p role="alert" className="text-sm text-red-700">{sheetError}</p>}
          </div>}
        <div className="mt-4 rounded-3xl border border-ink/10 bg-white/80 p-4 dark:border-white/10 dark:bg-white/5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h4 className="font-bold text-ink">PDF unido del servicio</h4>
              {temporaryMergedPdf?.omitted?.length ? (
                <p className="mt-2 text-xs font-semibold text-brass">Se generó parcial: {temporaryMergedPdf.omitted.length} canto(s) no se pudieron incluir.</p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => { setActivePdfIndex(0); setShowServicePdfs(true); }} data-tour="service-pdfs">Ver PDFs individuales</Button>
              {temporaryMergedPdf ? (
                <>
                  <Button variant="secondary" onClick={openTemporaryMergedPdf}>Abrir PDF unido</Button>
                  <Button variant="secondary" onClick={downloadTemporaryMergedPdf}>Descargar</Button>
                  <Button isLoading={isMergingServiceLocal} onClick={mergeServiceFromPublicPdfs}>Regenerar</Button>
                  <Button variant="danger" onClick={deleteTemporaryMergedPdf}>Borrar temporal</Button>
                </>
              ) : (
                <>
                  <Button isLoading={isMergingServiceLocal} onClick={mergeServiceFromPublicPdfs} data-tour="service-local-merge">Generar PDF unido</Button>

                  <Button variant="secondary" onClick={() => setShowLocalMerge(true)}>Unir desde mi computadora</Button>
                </>
              )}
            </div>
          </div>
        </div>
        </details>
        {selectedIsSpecial ? (
          <div className="mt-4 rounded-3xl border border-brass/25 bg-brass/10 p-4">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-brass" />
              <h4 className="font-bold text-ink">Programa especial</h4>
            </div>
            <p className="mt-2 text-sm leading-6 text-ink/60">Orden completo del servicio especial.</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {canEdit ? (
                <Button variant="secondary" onClick={openSpecialProgramEditor}>
                  <Pencil className="h-4 w-4" />
                  {specialProgramExists ? "Editar programa especial" : "Crear programa especial"}
                </Button>
              ) : null}
              <Button variant="secondary" onClick={viewSpecialProgram}>
                <Eye className="h-4 w-4" />
                Ver programa especial
              </Button>
            </div>
          </div>
        ) : null}
          </>
        ) : null}
      </Card>


      {selectedSchedule ? (
        <>
      <div className="grid gap-4">
        {serviceSongs.map((song) => (
          <Card
            key={`${song.index}-${song.title}`}
            className={`service-song-card group relative overflow-hidden ${focusMode ? "p-5 sm:p-6 md:p-8" : "p-4 md:p-5"} ${isAdmin ? "pr-14 md:pr-16" : ""}`}
            style={songCoverAccentStyle(song)}
          >
            <SongCoverBackdrop song={song} />
            {isAdmin ? (
              <Button
                variant="subtle"
                className="absolute right-3 top-3 z-[2] h-10 w-10 rounded-full border border-ink/10 bg-white/75 !px-0 text-ink/55 shadow-sm backdrop-blur hover:border-brass/40 hover:bg-white hover:text-brass dark:border-white/10 dark:bg-black/35 dark:text-white/65 dark:hover:bg-black/55 dark:hover:text-brass"
                onClick={() => setReplaceTarget(song)}
                aria-label={`Sustituir ${song.title}`}
                title="Sustituir canto"
              >
                <ArrowRightLeft className="!h-5 !w-5 shrink-0" size={20} strokeWidth={2.8} />
              </Button>
            ) : null}
            <div className={`relative z-[1] grid grid-cols-[44px_minmax(0,1fr)] gap-x-3 gap-y-3 sm:grid-cols-[52px_minmax(0,1fr)] sm:gap-x-4 ${showMusicalKey ? "xl:grid-cols-[52px_minmax(240px,1fr)_minmax(190px,auto)_240px] xl:items-center" : "xl:grid-cols-[52px_minmax(280px,1fr)_minmax(220px,auto)] xl:items-center"}`}>
              <div className="flex h-11 w-11 items-center justify-center self-start rounded-xl bg-ink text-lg font-bold text-white shadow-sm transition duration-200 group-hover:bg-brass group-active:scale-95 sm:h-12 sm:w-12 sm:rounded-2xl sm:text-xl">
                {song.index}
              </div>
              <div className="min-w-0">
                <div className="flex min-w-0 items-start gap-3">
                  <SongCoverImage
                    song={song}
                    wrapperClassName="h-11 w-11 rounded-xl border border-white/10 shadow-soft sm:h-20 sm:w-20 lg:h-24 lg:w-24"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="min-w-0 text-xl font-bold sm:text-2xl">
                        <SongNameLink songId={song.entry.songId} title={song.title} songs={songs}>{song.title}</SongNameLink>
                      </h3>
                      {showMusicalKey && song.hasKeyChange ? <span className="rounded-full bg-brass/12 px-3 py-1 text-xs font-bold text-brass">Cambio de tono</span> : null}
                    </div>
                    {song.artistOrSource ? (
                      <button
                        type="button"
                        className="service-song-secondary mt-1 block text-left text-sm font-semibold text-ink/65 underline-offset-2 transition hover:text-brass hover:underline dark:text-white/60 dark:hover:text-brass"
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          filterByArtist(song.artistOrSource);
                        }}
                      >
                        {song.artistOrSource}
                      </button>
                    ) : null}
                  </div>
                </div>
                {song.notes ? <p className="service-song-secondary mt-2 text-base text-ink/75 dark:text-white/70">{song.notes}</p> : null}
                {!isViewer ? <SongFollowUpNotice issues={getOutstandingSongFollowUps(song.entry.songId, schedules, selectedSchedule).slice(0, 1)} /> : null}
              </div>
              <div className="col-start-2 flex flex-wrap items-center gap-2 xl:col-start-auto xl:justify-end">
                {song.pdfUrl ? (
                  <a
                    className="relative inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-ink/10 bg-white/80 px-3 text-brass shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-brass/40 hover:shadow-soft active:scale-95 dark:border-white/15 dark:bg-black/80 dark:hover:bg-black"
                    href={song.pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Abrir PDF de letra y acordes"
                    title="Abrir PDF de letra y acordes"
                  >
                    <FileText className="h-6 w-6" />
                    <ExternalLink className="absolute right-1.5 top-1.5 h-2.5 w-2.5" />
                  </a>
                ) : null}
                <SongExternalLinks youtubeUrl={song.youtubeUrl} spotifyUrl={song.spotifyUrl} songTitle={song.title} />
                {showVocalPractice ? (
                  <Button
                    variant="accent"
                    className="shrink-0"
                    style={{ backgroundColor: accentColor, color: accentTextColor(accentColor) }}
                    onClick={() => setPracticeSong(song)}
                  >
                    <Headphones className="h-5 w-5" />
                    Practicar
                  </Button>
                ) : null}
              </div>
              {showMusicalKey ? <div className="col-start-2 rounded-2xl bg-brass/12 p-4 xl:col-start-auto">
                <p className="text-xs font-bold uppercase tracking-wide text-brass">Tono</p>
                <p className="mt-1 text-lg font-bold text-ink">
                  {song.capo > 0 ? `Capo ${song.capo} · Suena en ${song.keyWithCapo || song.mainKey || "sin tono"}` : `Sin capo · Tono ${song.mainKey || song.keyWithCapo || "sin tono"}`}
                </p>
                {song.capo > 0 && song.mainKey ? <p className="mt-2 text-sm text-ink/55">Tono base: {song.mainKey}</p> : null}
              </div> : null}
            </div>
          </Card>
        ))}
      </div>

      {!mediaMode && selectedSchedule.generalNotes ? (
        <Card>
          <h3 className="font-bold text-ink">Notas generales</h3>
          <p className="mt-2 leading-7 text-ink/62">{selectedSchedule.generalNotes}</p>
        </Card>
      ) : null}
        </>
      ) : null}

      {selectedSchedule ? (
        <>
      <VocalPracticeDialog
        open={Boolean(practiceSong)}
        onClose={() => setPracticeSong(null)}
        song={practiceSong}
        useLocal={useLocal}
        preferredVoice={profile?.voicePart || profile?.vocalPart || ""}
      />
      <Modal open={showSheet} title="Programa especial" onClose={() => setShowSheet(false)} wide panelClassName="h-[92dvh] md:h-[90vh] max-w-6xl flex flex-col">
        <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-ink/10 bg-white">
          {sheetUrl ? <iframe title="Programa especial" src={sheetUrl} className="h-full w-full" /> : null}
        </div>
      </Modal>

      <Modal open={showServicePdfs} title="PDFs del servicio" onClose={() => setShowServicePdfs(false)} wide panelClassName="h-[96dvh] md:h-[90vh] max-w-7xl flex flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p aria-live="polite" className="font-bold text-ink">{activePdfSong?.index}. {activePdfSong?.title}</p>
              <p className="text-xs font-semibold text-ink/65">{serviceSongs[activePdfIndex + 1] ? "Sigue · " + serviceSongs[activePdfIndex + 1].title : "Último canto"} · ← → para cambiar</p>
              <p className="text-sm text-ink/55">{getServiceDisplayLabel(selectedSchedule)} · {formatDate(selectedSchedule?.date)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={activePdfIndex <= 0} onClick={() => setActivePdfIndex((index) => Math.max(0, index - 1))}><ChevronLeft className="h-4 w-4" />Anterior</Button>
              <Select className="min-w-52" value={activePdfIndex} onChange={(event) => setActivePdfIndex(Number(event.target.value))}>
                {serviceSongs.map((song, index) => <option key={`${song.index}-${song.title}`} value={index}>{song.index}. {song.title}</option>)}
              </Select>
              <Button variant="secondary" disabled={activePdfIndex >= serviceSongs.length - 1} onClick={() => setActivePdfIndex((index) => Math.min(serviceSongs.length - 1, index + 1))}>Siguiente <ChevronRight className="h-4 w-4" /></Button>
              {activePdfSong?.pdfUrl ? <a className={linkButtonClass} href={activePdfSong.pdfUrl} target="_blank" rel="noreferrer">Abrir PDF <ExternalLink className="h-4 w-4" /></a> : null}
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {serviceSongs.map((song, index) => {
              const source = getSongPdfSource({ ...song.full, localPdfPath: song.localPdfPath, pdfUrl: song.pdfUrl, pdfPreviewUrl: song.previewUrl });
              return (
                <button
                  key={`${song.index}-${song.title}-jump`}
                  type="button"
                  onClick={() => setActivePdfIndex(index)}
                  className={`min-w-48 rounded-2xl border p-3 text-left text-sm transition ${index === activePdfIndex ? "border-brass bg-brass/10" : "border-ink/10 bg-white hover:border-brass/40"}`}
                >
                  <span className="block font-bold text-ink">{song.index}. {song.title}</span>
                  <span className="mt-1 block text-xs text-ink/55">{source.label}</span>
                </button>
              );
            })}
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-ink/10 bg-white">
            {activePdfSong?.previewUrl ? (
              <iframe title={`PDF ${activePdfSong.title}`} src={activePdfSong.previewUrl} className="h-full min-h-[72dvh] w-full md:min-h-full" />
            ) : (
              <div className="flex h-full min-h-[60dvh] items-center justify-center p-6 text-center text-sm font-semibold text-ink/60">
                Este canto no tiene PDF registrado.
              </div>
            )}
          </div>
          {activePdfSong?.previewUrl ? (
            <p className="text-sm text-ink/55">Si la vista previa no carga o no se desplaza correctamente, abre el PDF en una pestaña nueva.</p>
          ) : null}
        </div>
      </Modal>

      <Modal open={showSpecialProgramEditor} title={specialProgramExists ? "Editar programa especial" : "Crear programa especial"} onClose={() => setShowSpecialProgramEditor(false)} wide>
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-6 text-ink/60">Agrega el orden completo del servicio especial. Esto no reemplaza la lista normal de cantos.</p>
            <Button variant="secondary" onClick={addProgramItem}>
              <Plus className="h-4 w-4" />
              Agregar elemento
            </Button>
          </div>
          <div className="max-h-[58vh] overflow-auto pr-1">
            <SortableList
              items={programDraft}
              getId={(item, index) => `${item.songId || item.title || item.type || "item"}-${index}`}
              onReorder={(items) => setProgramDraft(normalizeSpecialProgramItems(items))}
              className="space-y-3"
            >
            {(item, index, dragHandleProps) => (
              <div className="rounded-2xl border border-ink/10 bg-white p-3">
                <div className="grid gap-3 md:grid-cols-[48px_80px_180px_120px_1fr]">
                  <div className="pt-6"><SortableHandle {...dragHandleProps} /></div>
                  <Field label="Orden">
                    <Input value={item.order} readOnly />
                  </Field>
                  <Field label="Tipo">
                    <Select value={item.type} onChange={(event) => updateProgramItem(index, "type", event.target.value)}>
                      {SPECIAL_PROGRAM_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                    </Select>
                  </Field>
                  <Field label="Color">
                    <Input type="color" value={item.categoryColor || getSpecialProgramTypeDefaultColor(item.type)} onChange={(event) => updateProgramItem(index, "categoryColor", event.target.value)} />
                  </Field>
                  <Field label="Título o descripción">
                    <Input value={item.title || ""} onChange={(event) => updateProgramItem(index, "title", event.target.value)} placeholder="Ej. Oración inicial" />
                  </Field>
                </div>
                {item.type === "Canto" ? (
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <Field label="Canto de esta programación">
                      <Select value={item.songId || ""} onChange={(event) => updateProgramItem(index, "songId", event.target.value)}>
                        <option value="">Selecciona un canto programado</option>
                        {scheduledProgramSongs.map((song) => <option key={song.id} value={song.songId}>{song.title}</option>)}
                      </Select>
                    </Field>
                    <Field label="Posición musical">
                      <Select value={item.position || "Antes de la prédica"} onChange={(event) => updateProgramItem(index, "position", event.target.value)}>
                        {SPECIAL_SONG_POSITIONS.map((position) => <option key={position} value={position}>{position}</option>)}
                      </Select>
                    </Field>
                  </div>
                ) : null}
                <Field label="Notas opcionales" className="mt-3">
                  <Textarea value={item.notes || ""} onChange={(event) => updateProgramItem(index, "notes", event.target.value)} />
                </Field>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <Button variant="subtle" className="h-10 w-10 px-0" disabled={index === 0} onClick={() => moveProgramItem(index, -1)} aria-label="Subir"><ArrowUp className="h-4 w-4" /></Button>
                  <Button variant="subtle" className="h-10 w-10 px-0" disabled={index === programDraft.length - 1} onClick={() => moveProgramItem(index, 1)} aria-label="Bajar"><ArrowDown className="h-4 w-4" /></Button>
                  <Button variant="danger" onClick={() => removeProgramItem(index)}>
                    <Trash2 className="h-4 w-4" />
                    Borrar
                  </Button>
                </div>
              </div>
            )}
            </SortableList>
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowSpecialProgramEditor(false)}>Cancelar</Button>
            <Button onClick={saveSpecialProgram}>Guardar programa</Button>
          </div>
        </div>
      </Modal>

      <Modal open={showLocalMerge} title="Unir PDFs desde mi computadora" onClose={() => setShowLocalMerge(false)} wide>
        <div className="space-y-4">
          <div className="rounded-2xl border border-ink/10 bg-white p-4">
            <input id="local-pdf-files" className="sr-only" type="file" accept="application/pdf,.pdf" multiple onChange={(event) => addLocalFiles([...(event.target.files || [])])} />
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="local-pdf-files" className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-charcoal">
                Seleccionar PDFs
              </label>
              <p className="text-sm text-ink/55">Los archivos se procesan solo en tu navegador. No se suben a la nube.</p>
            </div>
          </div>
          <div className="max-h-72 overflow-auto">
            {localFiles.length ? (
              <SortableList items={localFiles} getId={(item) => item.id} onReorder={setLocalFiles} className="space-y-2">
              {(item, index, dragHandleProps) => (
              <div className="grid gap-2 rounded-2xl bg-ink/5 p-3 sm:grid-cols-[42px_1fr_auto] sm:items-center">
                <SortableHandle {...dragHandleProps} />
                <p className="truncate text-sm font-semibold text-ink">{index + 1}. {item.file.name}</p>
                <div className="flex gap-1">
                  <Button variant="subtle" className="h-10 w-10 px-0" disabled={index === 0} onClick={() => moveLocalFile(index, -1)} aria-label="Subir"><ArrowUp className="h-4 w-4" /></Button>
                  <Button variant="subtle" className="h-10 w-10 px-0" disabled={index === localFiles.length - 1} onClick={() => moveLocalFile(index, 1)} aria-label="Bajar"><ArrowDown className="h-4 w-4" /></Button>
                  <Button variant="danger" className="h-10 w-10 px-0" onClick={() => setLocalFiles((current) => current.filter((file) => file.id !== item.id))} aria-label="Eliminar"><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
              )}
              </SortableList>
            ) : <p className="rounded-2xl bg-ink/5 p-4 text-sm text-ink/55">Selecciona varios archivos PDF para unirlos en el orden deseado.</p>}
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowLocalMerge(false)}>Cancelar</Button>
            <Button disabled={!localFiles.length} isLoading={isMergingLocalFiles} onClick={mergeLocalFiles}>Generar PDF unido</Button>
          </div>
        </div>
      </Modal>
        </>
      ) : null}

      <Modal open={Boolean(mergeResult)} title="No se pudo incluir todo" onClose={() => setMergeResult(null)}>
        <div className="space-y-4">
          <p className="text-sm leading-6 text-ink/60">
            La app solo intentó unir archivos definidos con Ruta PDF local dentro de public/pdfs. Los enlaces de Drive quedan disponibles para vista previa y apertura individual.
          </p>
          {!mergeResult?.included?.length ? (
            <p className="rounded-2xl bg-brass/12 px-4 py-3 text-sm font-semibold text-brass">
              No fue posible generar el PDF unido desde public/pdfs. Revisa que cada archivo exista en la carpeta pública del proyecto.
            </p>
          ) : null}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl bg-ink/5 p-4">
              <h3 className="font-bold text-ink">Incluidos</h3>
              <div className="mt-3 space-y-2 text-sm text-ink/60">
                {mergeResult?.included?.length ? mergeResult.included.map((item) => <p key={item.title}>{item.title} · {item.source}</p>) : <p>Ningún PDF pudo incluirse.</p>}
              </div>
            </div>
            <div className="rounded-2xl bg-ink/5 p-4">
              <h3 className="font-bold text-ink">Omitidos</h3>
              <div className="mt-3 space-y-2 text-sm text-ink/60">
                {mergeResult?.omitted?.map((item) => <p key={`${item.title}-${item.reason}`}>{item.title}: {item.reason}</p>)}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setMergeResult(null)}>Cancelar</Button>
            <Button disabled={!mergeResult?.blob} onClick={() => {
              downloadBlob(mergeResult.blob, mergeResult.fileName);
              setMergeResult(null);
            }}>
              Descargar PDF parcial
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(replaceTarget)}
        title="Sustitución inteligente"
        onClose={() => setReplaceTarget(null)}
        wide
        panelClassName="flex h-[min(92dvh,820px)] max-h-[92dvh] flex-col pb-[calc(env(safe-area-inset-bottom)+1rem)] md:max-h-[90dvh]"
        contentClassName="min-h-0 flex-1 overflow-hidden"
      >
        <div className="h-full min-h-0 space-y-4 overflow-y-auto overscroll-contain pr-1 touch-pan-y [-webkit-overflow-scrolling:touch]">
          <div className="smart-current-song-card overflow-hidden rounded-[1.75rem] border border-brass/25 bg-[linear-gradient(135deg,rgba(255,255,255,0.82),rgba(182,148,95,0.12))] p-4 shadow-soft backdrop-blur-xl">
            {bestReplacementSuggestion ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <SongCoverImage
                      song={bestReplacementSuggestion.song}
                      wrapperClassName="h-16 w-16 rounded-2xl border border-white/15 shadow-soft sm:h-20 sm:w-20"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brass">La mejor opción</p>
                      <h3 className="mt-1 text-2xl font-black text-ink">{bestReplacementSuggestion.song.title}</h3>
                      <p className="mt-1 text-sm text-ink/60">
                        {bestReplacementSuggestion.song.mainTheme || "Sin tema"} · {bestReplacementSuggestion.song.category || "sin categoría"} · {bestReplacementSuggestion.song.keyWithCapo || bestReplacementSuggestion.song.mainKey || "Sin tono"}
                      </p>
                      <p className="mt-2 text-xs font-bold text-ink/50">
                        {bestReplacementSuggestion.usageSummary?.lastUse || "Sin historial previo"} · {bestReplacementSuggestion.usageSummary?.monthly || "0 usos en 30 días"}
                      </p>
                    </div>
                  </div>
                  <ScoreBadge score={bestReplacementSuggestion.score || 0} label="Compatibilidad" />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button className="flex-1" onClick={() => confirmReplacement(bestReplacementSuggestion)}>
                    Sustituir por esta opción
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1"
                    onClick={() => window.open(`#/repertorio/${bestReplacementSuggestion.song.id}`, "_blank", "noopener,noreferrer")}
                  >
                    Ver detalle
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-brass">La mejor opción</p>
                <h3 className="mt-1 text-2xl font-black text-ink">Sin sugerencias disponibles</h3>
                <p className="mt-1 text-sm text-ink/60">No hay cantos alternativos fuera de esta programación.</p>
              </div>
            )}
          </div>
          <div className="grid gap-3 pb-[calc(env(safe-area-inset-bottom)+2rem)] md:grid-cols-2 md:pb-4">
            {alternateReplacementSuggestions.map((item) => (
              <RecommendationCard
                key={item.song.id}
                item={{ ...item, label: "Compatibilidad de sustitución" }}
                actionLabel="Sustituir"
                onAdd={confirmReplacement}
                onView={(song) => window.open(`#/repertorio/${song.id}`, "_blank", "noopener,noreferrer")}
              />
            ))}
          </div>
          {!replacementSuggestions.length ? <p className="rounded-2xl bg-ink/5 p-4 text-sm text-ink/55">No hay sugerencias disponibles fuera de esta programación.</p> : null}
        </div>
      </Modal>
    </div>
  );
}

