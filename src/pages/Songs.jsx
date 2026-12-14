import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, Download, Edit3, ExternalLink, FileDown, FileText, Music2, Plus, Search, Trash2, X } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { Field, Input, Select, Textarea } from "../components/ui/Field";
import { Modal } from "../components/ui/Modal";
import { SongExternalLinks } from "../components/ui/SongExternalLinks";
import { SongCoverImage, songCoverAccentStyle } from "../components/song/SongCoverArtwork";
import { SongCoverManager } from "../components/song/SongCoverManager";
import { PracticeGuideManager } from "../components/practice/PracticeGuideManager";
import { useAuth } from "../hooks/useAuth";
import { useMusicData } from "../hooks/useMusicData";
import {
  BASIC_KEYS,
  REVIEW_STATUSES,
  SONG_FORMATS,
  calculateKeyWithCapo,
  collectSongKeys,
  collectSongThemes,
  getSongCategoryOptions,
  getSongExternalChordsUrl,
  getSongPdfUrl,
  getSongSpotifyUrl,
  getSongYoutubeUrl,
  normalizeDrivePdfUrl,
  normalizeSearchText,
  normalizeSong
} from "../services/songUtils";
import { isPlannedSpecial } from "../services/plannedSong";
import { todayString } from "../services/dateUtils";
import { formatSongLastSung, getRecordedSongUsage } from "../services/songHistory";
import { canManageVocalPractice } from "../services/memberPresentation";
import { downloadRepertoireLyricsPdf } from "../services/lyricsPdf";
import { downloadFullRepertoirePdf } from "../services/repertoirePdf";

const blankSong = {
  title: "",
  artistOrSource: "",
  category: "normal",
  mainTheme: "",
  otherThemes: [],
  mainKey: "",
  originalKey: "",
  originalBpm: 0,
  timeSignature: "",
  originalEntryNote: "",
  churchBpm: 0,
  churchTimeSignature: "",
  churchEntryNote: "",
  capo: 0,
  keyWithCapo: "",
  hasKeyChange: false,
  format: "pdf",
  pdfUrl: "",
  drivePdfUrl: "",
  pdfPreviewUrl: "",
  localPdfPath: "",
  storagePdfUrl: "",
  youtubeUrl: "",
  spotifyUrl: "",
  chordsUrl: "",
  externalChordsUrl: "",
  musicReviewStatus: "pendiente",
  keynoteReviewStatus: "pendiente",
  pdfReviewStatus: "pendiente",
  sungBefore: false,
  lyricsSections: [],
  tags: [],
  internalNotes: ""
};

function Section({ title, children }) {
  return (
    <section className="rounded-2xl border border-ink/10 bg-white p-4">
      <h3 className="mb-3 text-base font-bold text-ink">{title}</h3>
      {children}
    </section>
  );
}

function ReviewBadge({ label, value }) {
  const complete = value === "completado";
  const reviewing = value === "en revisión";
  return (
    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${complete ? "bg-brass/15 text-brass" : reviewing ? "bg-blue-gray/15 text-blue-gray" : "bg-ink/7 text-ink/55"}`}>
      {label} {complete ? "✓" : reviewing ? "en revisión" : "pendiente"}
    </span>
  );
}

const getVisiblePdfInput = (song) => song.pdfUrl || song.drivePdfUrl || (!song.pdfUrl && !song.drivePdfUrl ? song.chordsUrl : "") || "";
const hasValue = (value) => Boolean(String(value || "").trim());
const hasGoogleDriveLink = (song) => [
  song.drivePdfUrl,
  song.pdfUrl,
  song.pdfPreviewUrl,
  song.chordsUrl
].some((value) => String(value || "").includes("drive.google.com"));
const hasExternalPdfOrChords = (song) => Boolean(getSongExternalChordsUrl(song) || song.chordsUrl || song.pdfUrl || song.drivePdfUrl || song.pdfPreviewUrl);
const linkCompleteness = (song) => ({
  youtube: hasValue(getSongYoutubeUrl(song)),
  spotify: hasValue(getSongSpotifyUrl(song)),
  drive: hasGoogleDriveLink(song),
  localPdf: hasValue(song.localPdfPath),
  externalPdf: hasExternalPdfOrChords(song)
});

const toneSummary = (song) => {
  if (Number(song.capo || 0) > 0) return `Capo ${song.capo} · Suena en ${song.keyWithCapo || song.mainKey || "--"}`;
  return `Sin capo · Tono ${song.mainKey || song.keyWithCapo || "--"}`;
};

const csvEscape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const todayFile = () => new Date().toISOString().slice(0, 10);

function SongLastSung({ date, today }) {
  return (
    <p className="flex items-start gap-1.5 text-xs font-semibold leading-5 text-ink/65">
      <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {date ? <span>Última vez: <time dateTime={date}>{formatSongLastSung(date, today)}</time></span> : <span>Sin fecha de canto registrada</span>}
    </p>
  );
}

const downloadCsv = (fileName, rows) => {
  const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};

const pdfSnippet = (song, term) => {
  const text = String(song.pdfSearchText || "");
  if (!text || !term) return "";
  const words = text.split(/\s+/).filter(Boolean);
  const index = words.findIndex((word) => normalizeSearchText(word).includes(term));
  if (index < 0) return "";
  return `... ${words.slice(Math.max(0, index - 5), index + 7).join(" ")} ...`;
};

const getSearchMatches = (song, query) => {
  const term = normalizeSearchText(query);
  if (!term) return [];
  const fields = [
    { label: "Coincidencia en título", values: [song.title] },
    { label: "Coincidencia en artista/fuente", values: [song.artistOrSource] },
    { label: "Coincidencia en tema", values: [song.mainTheme, ...(song.otherThemes || []), ...(song.tags || [])] },
    { label: "Coincidencia en categoría", values: [song.category] },
    { label: "Coincidencia en tono", values: [song.mainKey, song.keyWithCapo] },
    { label: "Coincidencia en comentario", values: [song.internalNotes] }
  ];

  const matches = fields
    .filter((field) => normalizeSearchText((field.values || []).filter(Boolean).join(" ")).includes(term))
    .map((field) => ({ label: field.label, type: "normal" }));
  const pdfText = [song.pdfSearchText, ...(song.pdfSearchTokens || [])].filter(Boolean).join(" ");
  if (normalizeSearchText(pdfText).includes(term)) {
    matches.unshift({
      label: song.pdfIndexMethod === "ocr" ? "Coincidencia en OCR" : "Coincidencia en PDF",
      type: "pdf",
      snippet: pdfSnippet(song, term)
    });
  }
  return matches.slice(0, 2);
};

function SearchMatchStrip({ matches }) {
  if (!matches?.length) return null;
  const hasPdfMatch = matches.some((match) => match.type === "pdf");
  const snippet = matches.find((match) => match.snippet)?.snippet;
  return (
    <div className={`mt-3 rounded-2xl border px-3 py-2 text-xs ${hasPdfMatch ? "border-brass/30 bg-brass/12 text-brass" : "border-ink/10 bg-ink/5 text-ink/60 dark:border-white/10 dark:bg-white/5 dark:text-white/65"}`}>
      <div className="flex flex-wrap gap-1.5">
        {matches.map((match) => (
          <span key={match.label} className={`rounded-full px-2 py-0.5 font-bold ${match.type === "pdf" ? "bg-brass text-white" : "bg-white/70 text-ink/65 dark:bg-white/10 dark:text-white/70"}`}>
            {match.label}
          </span>
        ))}
      </div>
      {snippet ? <p className="mt-1 line-clamp-1 text-[11px] font-semibold opacity-80">{snippet}</p> : null}
    </div>
  );
}

export function SongForm({ initialSong, themes = [], categoryOptions = [], keyPreference = "sharps", onSubmit, onCancel }) {
  const { profile } = useAuth();
  const showVocalPracticeEditor = canManageVocalPractice(profile);
  const normalizedInitial = normalizeSong(initialSong || blankSong, keyPreference);
  const [song, setSong] = useState(() => ({
    ...normalizedInitial,
    externalChordsUrl: getSongExternalChordsUrl(normalizedInitial)
  }));
  const [manualKey, setManualKey] = useState(Boolean(initialSong?.keyWithCapo && initialSong?.keyWithCapo !== calculateKeyWithCapo(initialSong?.mainKey, initialSong?.capo, keyPreference)));
  const [showLyrics, setShowLyrics] = useState(Boolean(normalizedInitial.lyricsSections?.length));
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const update = (field, value) => setSong((current) => ({ ...current, [field]: value }));

  useEffect(() => {
    if (!manualKey) {
      setSong((current) => ({
        ...current,
        keyWithCapo: calculateKeyWithCapo(current.mainKey, current.capo, keyPreference)
      }));
    }
  }, [song.mainKey, song.capo, keyPreference, manualKey]);

  const updatePdf = (value) => {
    setSong((current) => ({
      ...current,
      pdfUrl: value,
      drivePdfUrl: value.includes("drive.google.com") ? value : "",
      pdfPreviewUrl: normalizeDrivePdfUrl(value),
      chordsUrl: current.chordsUrl && current.chordsUrl !== getVisiblePdfInput(current) ? current.chordsUrl : value
    }));
  };

  const updateSection = (index, field, value) => {
    setSong((current) => ({
      ...current,
      lyricsSections: (current.lyricsSections || []).map((section, currentIndex) =>
        currentIndex === index ? { ...section, [field]: value } : section
      )
    }));
  };

  const addOtherTheme = (value) => {
    if (!value || song.otherThemes.includes(value)) return;
    update("otherThemes", [...song.otherThemes, value]);
  };

  const addLyricsSection = () => {
    setShowLyrics(true);
    setSong((current) => ({
      ...current,
      lyricsSections: current.lyricsSections?.length ? current.lyricsSections : [{ type: "verso", text: "" }]
    }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!song.title.trim() || isSaving) return;
    setIsSaving(true);
    setSaveError("");
    const visiblePdf = getVisiblePdfInput(song);
    const preview = normalizeDrivePdfUrl(song.drivePdfUrl || visiblePdf);
    const next = normalizeSong(
      {
        ...song,
        title: song.title.trim(),
        pdfUrl: visiblePdf || song.pdfUrl,
        drivePdfUrl: visiblePdf.includes("drive.google.com") ? visiblePdf : song.drivePdfUrl,
        pdfPreviewUrl: song.pdfPreviewUrl || preview,
        chordsUrl: song.externalChordsUrl || (!visiblePdf ? song.chordsUrl : ""),
        externalChordsUrl: song.externalChordsUrl || "",
        tags: [...new Set([song.mainTheme, ...(song.otherThemes || [])].filter(Boolean))],
        lyricsSections: showLyrics ? (song.lyricsSections || []).filter((section) => section.text?.trim() || section.type) : []
      },
      keyPreference
    );
    try {
      await onSubmit(next);
    } catch (error) {
      console.error("[SongForm] No se pudo guardar el canto.", error);
      setSaveError(error?.message || "No se pudo guardar el canto. Intenta nuevamente.");
    } finally {
      setIsSaving(false);
    }
  };

  const [panel,setPanel] = useState("General");
  const panels = ["General","Música","Letra","Enlaces","Portada","Revisión"];
  const revealInvalid = event => {
    const input = event.target;
    if (event.currentTarget.querySelector(":invalid") !== input) return;
    const destination = input.closest("[data-song-panel]")?.dataset.songPanel;
    if (!destination || destination === panel) return;
    event.preventDefault();
    setPanel(destination);
    requestAnimationFrame(() => { input.focus(); input.reportValidity(); });
  };
  return (
    <form onSubmit={submit} onInvalidCapture={revealInvalid} className="song-form flex max-h-[calc(100dvh-8rem)] flex-col overflow-hidden sm:max-h-[calc(100dvh-10rem)]">
      <div className="mb-3 grid shrink-0 grid-cols-3 gap-1 rounded-xl bg-ink/5 p-1 sm:grid-cols-6" role="group" aria-label="Secciones del canto">
        {panels.map(name => <Button key={name} variant={panel === name ? "primary" : "subtle"} className="!px-1" aria-pressed={panel===name} onClick={() => setPanel(name)}>{name}</Button>)}
      </div>
<div data-song-panel="General" hidden={panel !== "General"} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pr-1">
        <Section title="Información básica">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Nombre">
              <Input value={song.title} onChange={(event) => update("title", event.target.value)} required />
            </Field>
            <Field label="Artista o fuente">
              <Input value={song.artistOrSource || ""} onChange={(event) => update("artistOrSource", event.target.value)} />
            </Field>
            <Field label="Categoría">
              <Select value={song.category || "normal"} onChange={(event) => update("category", event.target.value)}>
                {getSongCategoryOptions({ songCategoryOptions: categoryOptions }, [], song.category).map((category) => <option key={category}>{category}</option>)}
              </Select>
            </Field>
          </div>
        </Section>
        <Section title="Temas">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Tema principal">
              <Select value={song.mainTheme || ""} onChange={(event) => update("mainTheme", event.target.value)}>
                <option value="">Sin tema</option>
                {themes.map((theme) => <option key={theme}>{theme}</option>)}
              </Select>
            </Field>
            <Field label="Otros temas">
              <Select value="" onChange={(event) => addOtherTheme(event.target.value)}>
                <option value="">Agregar tema</option>
                {themes.map((theme) => <option key={theme}>{theme}</option>)}
              </Select>
            </Field>
          </div>
          {song.otherThemes?.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {song.otherThemes.map((theme) => (
                <button key={theme} type="button" className="rounded-full bg-ink px-3 py-1 text-xs font-semibold text-white" onClick={() => update("otherThemes", song.otherThemes.filter((item) => item !== theme))}>
                  {theme} ×
                </button>
              ))}
            </div>
          ) : null}
        </Section>
</div>
<div data-song-panel="Música" hidden={panel !== "Música"} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pr-1">
        <Section title="Tonalidad y capo">
          <div className="grid gap-4 md:grid-cols-4">
            <Field label="Tonalidad principal">
              <Select value={song.mainKey || ""} onChange={(event) => update("mainKey", event.target.value)}>
                {BASIC_KEYS.map((key) => <option key={key} value={key}>{key || "Sin tono"}</option>)}
              </Select>
            </Field>
            <Field label="Capo">
              <Input type="number" min="0" max="12" value={song.capo ?? 0} onChange={(event) => update("capo", Number(event.target.value))} />
            </Field>
            <Field label="Tonalidad con capo">
              <Input value={song.keyWithCapo || ""} readOnly={!manualKey} onChange={(event) => update("keyWithCapo", event.target.value)} />
            </Field>
            <Field label="Cambio de tono">
              <Select value={song.hasKeyChange ? "si" : "no"} onChange={(event) => update("hasKeyChange", event.target.value === "si")}>
                <option value="no">No</option>
                <option value="si">Sí</option>
              </Select>
            </Field>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm font-semibold text-ink/60">
            <input type="checkbox" checked={manualKey} onChange={(event) => setManualKey(event.target.checked)} />
            Editar tonalidad con capo manualmente
          </label>
        </Section>

        {showVocalPracticeEditor ? (
          <>
            <Section title="Versión de la iglesia">
              <div className="mb-4 rounded-xl border border-brass/20 bg-brass/8 px-3 py-2 text-sm text-ink/65">
                Tonalidad con capo: <strong className="text-ink">{song.keyWithCapo || song.mainKey || "Sin registrar"}</strong>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="BPM">
                  <Input type="number" min="30" max="240" value={song.churchBpm || ""} onChange={(event) => update("churchBpm", event.target.value ? Number(event.target.value) : 0)} />
                </Field>
                <Field label="Compás">
                  <Select value={song.churchTimeSignature || ""} onChange={(event) => update("churchTimeSignature", event.target.value)}>
                    <option value="">Sin registrar</option>
                    {["2/4", "3/4", "4/4", "6/8"].map((item) => <option key={item}>{item}</option>)}
                  </Select>
                </Field>
                <Field label="Nota inicial">
                  <Input value={song.churchEntryNote || ""} onChange={(event) => update("churchEntryNote", event.target.value)} placeholder="E4, C#4…" />
                </Field>
              </div>
              <p className="mt-3 text-sm text-ink/55">Estos datos describen la versión que se usa de forma habitual en todos los servicios.</p>
            </Section>

            <Section title="Versión original">
              <div className="grid gap-4 md:grid-cols-4">
                <Field label="Tonalidad original">
                  <Input value={song.originalKey || ""} onChange={(event) => update("originalKey", event.target.value)} placeholder="C, Bb, F#m…" />
                </Field>
                <Field label="BPM original">
                  <Input type="number" min="30" max="240" value={song.originalBpm || ""} onChange={(event) => update("originalBpm", event.target.value ? Number(event.target.value) : 0)} />
                </Field>
                <Field label="Compás original">
                  <Select value={song.timeSignature || ""} onChange={(event) => update("timeSignature", event.target.value)}>
                    <option value="">Sin registrar</option>
                    {["2/4", "3/4", "4/4", "6/8"].map((item) => <option key={item}>{item}</option>)}
                  </Select>
                </Field>
                <Field label="Nota inicial original">
                  <Input value={song.originalEntryNote || ""} onChange={(event) => update("originalEntryNote", event.target.value)} placeholder="E4, C#4…" />
                </Field>
              </div>
              <p className="mt-3 text-sm text-ink/55">Estos datos corresponden a la grabación de referencia y permiten compararla con la versión de la iglesia.</p>
            </Section>

            {song.id ? <PracticeGuideManager song={song} /> : null}
          </>
        ) : null}
</div>
<div data-song-panel="Letra" hidden={panel !== "Letra"} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pr-1">
        <Section title="Letra por secciones">
          {!showLyrics ? (
            <Button variant="subtle" onClick={addLyricsSection}>
              <Plus className="h-4 w-4" />
              Agregar letra manual
            </Button>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-ink/55">Esta letra tendrá prioridad en el PDF de letras y las láminas. Separa diapositivas con una línea vacía.</p>
                <Button variant="subtle" onClick={() => update("lyricsSections", [...(song.lyricsSections || []), { type: "verso", text: "" }])}>
                  <Plus className="h-4 w-4" />
                  Sección
                </Button>
              </div>
              <div className="mt-3 space-y-3">
                {(song.lyricsSections || []).map((section, index) => (
                  <div key={index} className="grid gap-3 rounded-2xl border border-ink/10 bg-stonewash p-3 md:grid-cols-[180px_1fr_44px]">
                    <Select value={section.type} onChange={(event) => updateSection(index, "type", event.target.value)}>
                      {["verso", "coro", "puente", "final", "instrumental"].map((type) => <option key={type}>{type}</option>)}
                    </Select>
                    <Textarea value={section.text} onChange={(event) => updateSection(index, "text", event.target.value)} placeholder="Letra manual opcional" />
                    <Button variant="danger" aria-label={"Quitar sección " + (index+1)} className="h-11 w-11 !p-0" onClick={() => update("lyricsSections", song.lyricsSections.filter((_, itemIndex) => itemIndex !== index))}>×</Button>
                  </div>
                ))}
              </div>
            </>
          )}
        </Section>
</div>
<div data-song-panel="Enlaces" hidden={panel !== "Enlaces"} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pr-1">
        <Section title="Archivos y enlaces">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="PDF de letra y acordes">
              <Input value={getVisiblePdfInput(song)} onChange={(event) => updatePdf(event.target.value)} placeholder="https://drive.google.com/file/d/..." />
            </Field>
            <Field label="Ruta PDF local, opcional">
              <Input value={song.localPdfPath || ""} onChange={(event) => update("localPdfPath", event.target.value)} placeholder="/pdfs/nombre-del-canto.pdf" />
              <p className="mt-2 text-xs leading-5 text-ink/55">
                Si el archivo esta en public/pdfs/Glorificate.pdf, escribe /pdfs/Glorificate.pdf. Tambien se aceptan rutas como pdfs/Glorificate.pdf; no es necesario escribir public/.
              </p>
            </Field>
            <Field label="YouTube">
              <Input value={song.youtubeUrl || ""} onChange={(event) => update("youtubeUrl", event.target.value)} placeholder="https://youtube.com/..." />
            </Field>
            <Field label="Spotify">
              <Input value={song.spotifyUrl || ""} onChange={(event) => update("spotifyUrl", event.target.value)} placeholder="https://open.spotify.com/..." />
            </Field>
            <Field label="Acordes externos opcional">
              <Input value={song.externalChordsUrl || ""} onChange={(event) => update("externalChordsUrl", event.target.value)} placeholder="Link externo si es distinto del PDF" />
            </Field>
          </div>
          <p className="mt-3 text-sm text-ink/55">Pega un link compartido de Google Drive o un link directo a PDF. La app intentará generar la vista previa automáticamente.</p>
          <p className="mt-2 text-sm text-ink/55">La ruta PDF local solo funciona si el archivo existe dentro de public/pdfs en el proyecto. Estos PDFs serán públicos en GitHub Pages.</p>
        </Section>
</div>
<div data-song-panel="Portada" hidden={panel !== "Portada"} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pr-1">
        {song.id ? (
          <SongCoverManager
            song={song}
            onCoverChanged={(updates) => setSong((current) => ({ ...current, ...updates }))}
          />
        ) : (
          <Section title="Portada visual">
            <p className="text-sm text-ink/55">Guarda primero el canto para poder subir su portada.</p>
          </Section>
        )}
</div>
<div data-song-panel="Revisión" hidden={panel !== "Revisión"} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pr-1">
        <Section title="Estado de revisión">
          <div className="grid gap-4 md:grid-cols-4">
            <Field label="Revisión musical">
              <Select value={song.musicReviewStatus} onChange={(event) => update("musicReviewStatus", event.target.value)}>
                {REVIEW_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </Select>
            </Field>
            <Field label="Revisión Keynote">
              <Select value={song.keynoteReviewStatus} onChange={(event) => update("keynoteReviewStatus", event.target.value)}>
                {REVIEW_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </Select>
            </Field>
            <Field label="Revisión PDF">
              <Select value={song.pdfReviewStatus} onChange={(event) => update("pdfReviewStatus", event.target.value)}>
                {REVIEW_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </Select>
            </Field>
            <Field label="Ya se ha cantado">
              <Select value={song.sungBefore ? "si" : "no"} onChange={(event) => update("sungBefore", event.target.value === "si")}>
                <option value="si">Sí</option>
                <option value="no">No</option>
              </Select>
            </Field>
          </div>
        </Section>

        <Section title="Comentarios">
          <Field label="Comentarios internos">
            <Textarea value={song.internalNotes || ""} onChange={(event) => update("internalNotes", event.target.value)} />
          </Field>
        </Section>
</div>

      <div className="mt-2 flex shrink-0 flex-wrap justify-end gap-2 border-t border-ink/10 bg-stonewash pt-2">
        <div className="mr-auto min-w-0 basis-full empty:hidden sm:basis-auto">
          {saveError ? <p role="alert" className="max-w-md text-sm font-semibold text-red-700 dark:text-red-200">{saveError}</p> : null}
        </div>
        <Button variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
        <Button type="submit" isLoading={isSaving}>Guardar canto</Button>
      </div>
    </form>
  );
}

export function Songs() {
  const { canEdit, canDelete, profile } = useAuth();
  const isViewer = profile?.role === "viewer";
  const [repertoirePdfProgress, setRepertoirePdfProgress] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { songs, schedules, plannedNewSongs = [], themes, settings, deleteSong, saveSong } = useMusicData();
  const [filters, setFilters] = useState({
    query: "",
    category: "",
    mainTheme: "",
    otherTheme: "",
    key: "",
    capo: "",
    music: "",
    keynote: "",
    pdf: "",
    sung: "",
    format: "",
    keyChange: "",
    localPdf: "",
    youtube: "",
    spotify: "",
    driveLink: "",
    externalPdf: "",
    missingLinks: "",
    smartPreset: "",
    smartPresetLabel: "",
    artist: "",
    history: ""
  });
  const [viewMode, setViewMode] = useState(() => localStorage.getItem("roca-eterna-song-view-mode") || "cards");
  const [editingSong, setEditingSong] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const activePlannedSongs = useMemo(
    () => plannedNewSongs.filter((item) => !isPlannedSpecial(item) && !["estrenado", "cancelado"].includes(normalizeSearchText(item.status))),
    [plannedNewSongs]
  );
  const plannedSongIds = useMemo(
    () => new Set(activePlannedSongs.map((item) => item.songId).filter(Boolean)),
    [activePlannedSongs]
  );
  const plannedWithoutSong = useMemo(
    () => activePlannedSongs.filter((item) => !item.songId || !songs.some((song) => song.id === item.songId)),
    [activePlannedSongs, songs]
  );

  useEffect(() => {
    const editSongId = location.state?.editSongId;
    if (!editSongId || !canEdit) return;
    const target = songs.find((song) => song.id === editSongId);
    if (target) {
      setEditingSong(target);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [canEdit, location.pathname, location.state, navigate, songs]);

  useEffect(() => {
    const params = new URLSearchParams(location.search || "");
    if (!params.size) return;
    const smartFilter = params.get("smartFilter") || "";
    const filterAlias = params.get("filter") || "";
    const query = params.get("q") || params.get("smart") || "";
    const artist = params.get("artist") || "";
    const filterMap = {
      "missing-youtube": { youtube: "without", label: "Sin YouTube" },
      "missing-spotify": { spotify: "without", label: "Sin Spotify" },
      "missing-drive-pdf": { driveLink: "without", label: "Sin PDF Drive" },
      "missing-local-pdf": { localPdf: "without", label: "Sin PDF local" },
      "missing-keynote": { keynote: "pendiente", label: "Sin Keynote" },
      "missing-music-review": { music: "pendiente", label: "Sin revisión musical" },
      "missing-key": { smartPreset: "missing-key", label: "Sin tono" },
      "missing-theme": { smartPreset: "missing-theme", label: "Sin tema" },
      "ocr-pending": { smartPreset: "ocr-pending", label: "OCR pendiente" },
      "unused-ready": { smartPreset: "unused-ready", label: "Listos poco usados" },
      "hymns-ready": { smartPreset: "hymns-ready", label: "Himnos listos" },
      repeated: { smartPreset: "repeated", label: "Repetidos este mes" }
    };
    const aliasFilter = filterMap[filterAlias] || {};
    if (isViewer) {
      setFilters((current) => ({
        ...clearFilterValues,
        query: query || current.query,
        artist: artist || ""
      }));
      return;
    }
    setFilters((current) => ({
      ...current,
      query: query || current.query,
      artist: artist || current.artist,
      youtube: aliasFilter.youtube || (smartFilter === "youtube" ? "without" : current.youtube),
      spotify: aliasFilter.spotify || (smartFilter === "spotify" ? "without" : current.spotify),
      driveLink: aliasFilter.driveLink || (smartFilter === "drive" ? "without" : current.driveLink),
      localPdf: aliasFilter.localPdf || (smartFilter === "localPdf" ? "without" : current.localPdf),
      music: aliasFilter.music || current.music,
      keynote: aliasFilter.keynote || (smartFilter === "keynote" ? "pendiente" : current.keynote),
      key: smartFilter === "key" ? "" : current.key,
      mainTheme: smartFilter === "theme" ? "" : current.mainTheme,
      missingLinks: ["youtube", "spotify", "drive", "localPdf"].includes(smartFilter) ? "missing" : current.missingLinks,
      smartPreset: aliasFilter.smartPreset || current.smartPreset,
      smartPresetLabel: aliasFilter.label || current.smartPresetLabel
    }));
  }, [isViewer, location.search]);

  const themeOptions = useMemo(() => collectSongThemes(songs, themes), [songs, themes]);
  const keyOptions = useMemo(() => collectSongKeys(songs), [songs]);
  const capoOptions = useMemo(() => [...new Set(songs.map((song) => song.capo).filter((capo) => capo !== undefined && capo !== ""))].sort((a, b) => Number(a) - Number(b)), [songs]);
  const categories = useMemo(() => getSongCategoryOptions(settings, songs), [settings, songs]);
  const artistOptions = useMemo(
    () => [...new Set(songs.map((song) => String(song.artistOrSource || "").trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" })),
    [songs]
  );
  const formats = useMemo(() => [...new Set([...SONG_FORMATS, ...songs.map((song) => song.format).filter(Boolean)])], [songs]);
  const [historyNow, setHistoryNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setHistoryNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const historyToday = todayString(historyNow);
  const realUsageBySong = useMemo(() => getRecordedSongUsage(songs, schedules, historyNow), [songs, schedules, historyNow]);

  const setFilter = (field, value) => setFilters((current) => ({ ...current, [field]: value }));
  const filterByArtist = (artist) => {
    const value = String(artist || "").trim();
    if (!value) return;
    setFilters({ ...clearFilterValues, artist: value });
    navigate(`/repertorio?artist=${encodeURIComponent(value)}`);
  };
  const clearFilterValues = {
    query: "",
    category: "",
    mainTheme: "",
    otherTheme: "",
    key: "",
    capo: "",
    music: "",
    keynote: "",
    pdf: "",
    sung: "",
    format: "",
    keyChange: "",
    localPdf: "",
    youtube: "",
    spotify: "",
    driveLink: "",
    externalPdf: "",
    missingLinks: "",
    smartPreset: "",
    smartPresetLabel: "",
    artist: "",
    history: ""
  };
  const clearFilters = () => setFilters(clearFilterValues);

  const favKey = "roca:fav:" + (profile?.uid || profile?.email || "demo");
  const [favorites, setFavorites] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(favKey) || "[]")); } catch { return new Set(); }
  });
  const [onlyFav, setOnlyFav] = useState(false);
  const favoriteButton = id => <button type="button" className="p-2 text-xl text-brass" aria-pressed={favorites.has(id)}
    aria-label={favorites.has(id) ? "Quitar de favoritos" : "Agregar a favoritos"} onClick={e => {
      e.stopPropagation();
      const next = new Set(favorites);
      if (next.has(id)) next.delete(id); else next.add(id);
      setFavorites(next);
      try { localStorage.setItem(favKey, JSON.stringify([...next])); } catch { /* Sólo en memoria */ }
    }}>{favorites.has(id) ? "★" : "☆"}</button>;
  const [order, setOrder] = useState("default");
  const [compact, setCompact] = useState(false);
  const filteredSongs = useMemo(
    () =>
      songs.filter((song) => {
        if (onlyFav && !favorites.has(song.id)) return false;
        const searchText = isViewer
          ? [song.title, song.artistOrSource, song.mainTheme, ...(song.otherThemes || []), song.pdfSearchText, song.pdfOcrText, song.pdfText, song.lyricsText, ...(song.pdfSearchTokens || [])].join(" ")
          : [
              song.title,
              song.artistOrSource,
              song.category,
              song.mainTheme,
              ...(song.otherThemes || []),
              ...(song.tags || []),
              song.mainKey,
              song.keyWithCapo,
              song.internalNotes,
              song.pdfSearchText, song.pdfOcrText, song.pdfText, song.lyricsText,
              ...(song.pdfSearchTokens || [])
            ].join(" ");
        const matchesQuery = !filters.query || normalizeSearchText([searchText, ...(song.lyricsSections || []).map(s => s.text)].join(" ")).includes(normalizeSearchText(filters.query));
        const matchesCategory = !filters.category || song.category === filters.category;
        const matchesMainTheme = !filters.mainTheme || song.mainTheme === filters.mainTheme;
        const matchesOtherTheme = !filters.otherTheme || (song.otherThemes || []).includes(filters.otherTheme) || (song.tags || []).includes(filters.otherTheme);
        const matchesKey = !filters.key || song.mainKey === filters.key || song.keyWithCapo === filters.key;
        const matchesCapo = filters.capo === "" || Number(song.capo || 0) === Number(filters.capo);
        const matchesMusic = !filters.music || song.musicReviewStatus === filters.music;
        const matchesKeynote = !filters.keynote || song.keynoteReviewStatus === filters.keynote;
        const matchesPdf = !filters.pdf || song.pdfReviewStatus === filters.pdf;
        const matchesSung = !filters.sung || (filters.sung === "si" ? song.sungBefore : !song.sungBefore);
        const matchesFormat = !filters.format || song.format === filters.format;
        const matchesKeyChange = !filters.keyChange || (filters.keyChange === "si" ? song.hasKeyChange : !song.hasKeyChange);
        const matchesArtist = !filters.artist || normalizeSearchText(song.artistOrSource) === normalizeSearchText(filters.artist);
        const usageCount = realUsageBySong.get(song.id)?.count || 0;
        const hasHistory = usageCount > 0;
        const matchesHistory = !filters.history
          || (filters.history === "with" && hasHistory)
          || (filters.history === "without" && !hasHistory);
        const links = linkCompleteness(song);
        const hasLocalPdf = links.localPdf;
        const matchesLocalPdf = !filters.localPdf
          || (filters.localPdf === "with" && hasLocalPdf)
          || (filters.localPdf === "without" && !hasLocalPdf)
          || (filters.localPdf === "invalid" && ["missing", "failed", "error"].includes(song.pdfIndexStatus || song.localPdfStatus));
        const matchesYoutube = !filters.youtube || (filters.youtube === "with" ? links.youtube : !links.youtube);
        const matchesSpotify = !filters.spotify || (filters.spotify === "with" ? links.spotify : !links.spotify);
        const matchesDriveLink = !filters.driveLink || (filters.driveLink === "with" ? links.drive : !links.drive);
        const matchesExternalPdf = !filters.externalPdf || (filters.externalPdf === "with" ? links.externalPdf : !links.externalPdf);
        const requiredLinks = [links.youtube, links.spotify, links.drive, links.localPdf];
        const matchesMissingLinks = !filters.missingLinks
          || (filters.missingLinks === "missing" && requiredLinks.some((value) => !value))
          || (filters.missingLinks === "complete" && requiredLinks.every(Boolean));
        const categoryText = normalizeSearchText(song.category);
        const hasIndexedText = Boolean(song.pdfSearchText || song.pdfOcrText || song.pdfText || (song.pdfSearchTokens || []).length);
        const matchesSmartPreset = !filters.smartPreset
          || (filters.smartPreset === "missing-key" && !(song.mainKey || song.keyWithCapo))
          || (filters.smartPreset === "missing-theme" && !song.mainTheme)
          || (filters.smartPreset === "ocr-pending" && !hasIndexedText)
          || (filters.smartPreset === "unused-ready" && song.keynoteReviewStatus === "completado" && usageCount === 0)
          || (filters.smartPreset === "hymns-ready" && categoryText.includes("himno") && song.keynoteReviewStatus === "completado")
          || (filters.smartPreset === "repeated" && usageCount >= 2);
        if (isViewer) return matchesQuery && matchesArtist;
        return matchesQuery && matchesCategory && matchesMainTheme && matchesOtherTheme && matchesKey && matchesCapo && matchesMusic && matchesKeynote && matchesPdf && matchesSung && matchesFormat && matchesKeyChange && matchesArtist && matchesHistory && matchesLocalPdf && matchesYoutube && matchesSpotify && matchesDriveLink && matchesExternalPdf && matchesMissingLinks && matchesSmartPreset;
      }).sort((a,b) => {
        if (order === "default") return 0;
        const x = realUsageBySong.get(a.id), y = realUsageBySong.get(b.id);
        const diff = order === "uses" ? (x?.count || 0) - (y?.count || 0) :
          (order === "recent" ? -1 : 1) * (x?.lastDate || "").localeCompare(y?.lastDate || "");
        return diff || a.title.localeCompare(b.title, "es");
      }),
    [filters, isViewer, realUsageBySong, songs, order, favorites, onlyFav]
  );

  const handleDelete = async (song) => {
    if (confirm(`¿Eliminar "${song.title}" del repertorio?`)) await deleteSong(song.id);
  };

  const exportRepertoire = () => {
    const rows = [
      [
        "titulo",
        "artista_fuente",
        "categoría",
        "tema_principal",
        "otros_temas",
        "tono_principal",
        "capo",
        "tono_con_capo_suena_en",
        "cambio_de_tono",
        "pdf_google_drive",
        "ruta_pdf_local",
        "youtube",
        "spotify",
        "acordes_externos",
        "revision_keynote",
        "pdf_local_indexado",
        "estado_de_indexacion",
        "comentario",
        "ultima_vez_usado",
        "veces_usado_en_programaciones_reales"
      ],
      ...filteredSongs.map((song) => [
        song.title,
        song.artistOrSource,
        song.category,
        song.mainTheme,
        (song.otherThemes || []).join("; "),
        song.mainKey,
        song.capo ?? 0,
        song.keyWithCapo,
        song.hasKeyChange ? "si" : "no",
        song.drivePdfUrl || song.pdfUrl || "",
        song.localPdfPath || "",
        getSongYoutubeUrl(song),
        getSongSpotifyUrl(song),
        getSongExternalChordsUrl(song),
        song.keynoteReviewStatus || "",
        song.pdfIndexStatus === "indexed" ? "si" : "no",
        song.pdfIndexStatus || "",
        song.internalNotes || "",
        realUsageBySong.get(song.id)?.lastDate || "",
        realUsageBySong.get(song.id)?.count || 0
      ])
    ];
    downloadCsv(`repertorio-roca-eterna-${todayFile()}.csv`, rows);
  };

  const generateFullRepertoire = async () => {
    if (repertoirePdfProgress?.status === "running") return;
    setRepertoirePdfProgress({
      status: "running",
      percent: 1,
      message: "Preparando el repertorio completo…"
    });
    try {
      const result = await downloadFullRepertoirePdf(songs, { onProgress: setRepertoirePdfProgress });
      const warningCount = result.omitted.length + result.ocrFailures.length;
      setRepertoirePdfProgress({
        status: warningCount ? "warning" : "done",
        percent: 100,
        message: warningCount
          ? `${result.fileName} se descargó con ${result.included.length} cantos; revisa el resumen.`
          : `${result.fileName} se descargó correctamente.`,
        result
      });
    } catch (error) {
      setRepertoirePdfProgress({
        status: "error",
        percent: 0,
        message: error?.message || "No se pudo generar el PDF completo del repertorio."
      });
    }
  };

  const closeModal = () => {
    setEditingSong(null);
    setIsAdding(false);
  };
  const clearSmartRouteFilter = () => {
    clearFilters();
    navigate("/repertorio", { replace: true });
  };

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-ink">{filteredSongs.length} de {songs.length} cantos</h2>
          {canEdit && <Button onClick={() => setIsAdding(true)} data-tour="song-add"><Plus size={16}/>Agregar canto</Button>}
        </div>
        <details className="mt-2">
          <summary className="w-fit cursor-pointer py-2 text-sm font-semibold text-ink/70">Descargas y exportación</summary>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={generateFullRepertoire}
              isLoading={repertoirePdfProgress?.status === "running"}
            >
              <FileDown className="h-4 w-4" />
              Generar repertorio PDF
            </Button>
            {canEdit ? (
              <>
              <Button variant="secondary" onClick={exportRepertoire}>
                <Download className="h-4 w-4" />
                Exportar repertorio
              </Button>
              <Button variant="secondary" onClick={() => downloadRepertoireLyricsPdf(filteredSongs)}>
                <FileText className="h-4 w-4" />
                Exportar letras
              </Button>
              </>
            ) : null}
          </div>
        </details>

        {repertoirePdfProgress ? (
          <div
            className={`mt-4 rounded-2xl border px-4 py-3 ${
              repertoirePdfProgress.status === "error"
                ? "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/35 dark:text-red-100"
                : repertoirePdfProgress.status === "warning"
                  ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-100"
                  : "border-brass/25 bg-brass/8 text-ink"
            }`}
            role="status"
            aria-live="polite"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{repertoirePdfProgress.message}</p>
                {repertoirePdfProgress.status === "running" ? (
                  <>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/10">
                      <div
                        className="h-full rounded-full bg-brass transition-[width] duration-300"
                        style={{ width: `${Math.max(2, repertoirePdfProgress.percent || 0)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs font-semibold opacity-65">
                      {repertoirePdfProgress.percent || 0}%
                      {repertoirePdfProgress.pageNumber
                        ? ` · página ${repertoirePdfProgress.pageNumber} de ${repertoirePdfProgress.totalPages}`
                        : ""}
                      {Number.isFinite(repertoirePdfProgress.ocrProgress)
                        ? ` · OCR ${repertoirePdfProgress.ocrProgress}%`
                        : ""}
                    </p>
                  </>
                ) : null}
                {repertoirePdfProgress.result ? (
                  <div className="mt-1 space-y-1 text-xs font-semibold opacity-70">
                    <p>
                      {repertoirePdfProgress.result.totalPages} páginas · {repertoirePdfProgress.result.ocrPageCount} con OCR
                      {repertoirePdfProgress.result.omitted.length ? ` · ${repertoirePdfProgress.result.omitted.length} cantos omitidos` : ""}
                      {repertoirePdfProgress.result.ocrFailures.length ? ` · ${repertoirePdfProgress.result.ocrFailures.length} páginas sin OCR` : ""}
                    </p>
                    {repertoirePdfProgress.result.omitted.length ? (
                      <p>Omitidos: {repertoirePdfProgress.result.omitted.slice(0, 4).map((item) => item.title).join(", ")}{repertoirePdfProgress.result.omitted.length > 4 ? "…" : ""}</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {repertoirePdfProgress.status !== "running" ? (
                <button
                  type="button"
                  className="rounded-lg p-1 opacity-55 transition hover:bg-black/5 hover:opacity-100"
                  onClick={() => setRepertoirePdfProgress(null)}
                  aria-label="Cerrar resumen"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="mt-2">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-ink/35" />
            <Input className="pl-9" placeholder={isViewer ? "Buscar por título o letra del PDF" : "Buscar título, artista, tema o letra"} value={filters.query} onChange={(event) => setFilter("query", event.target.value)} />
          </div>
        </div>
        {!isViewer && <details className="mt-2">
          <summary className="w-fit cursor-pointer py-2 text-sm font-semibold text-ink/70">Filtros {Object.keys(filters).some(k => k !== "query" && filters[k]) && "· activos"}</summary>
          <div className="mt-2 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Select value={filters.category} onChange={(event) => setFilter("category", event.target.value)}>
            <option value="">Todas las categorías</option>
            {categories.map((category) => <option key={category}>{category}</option>)}
          </Select>
          <Select value={filters.mainTheme} onChange={(event) => setFilter("mainTheme", event.target.value)}>
            <option value="">Tema principal</option>
            {themeOptions.map((theme) => <option key={theme}>{theme}</option>)}
          </Select>
          <Select value={filters.artist} onChange={(event) => setFilter("artist", event.target.value)}>
            <option value="">Todos los artistas/fuentes</option>
            {artistOptions.map((artist) => <option key={artist} value={artist}>{artist}</option>)}
          </Select>
          <Select value={filters.history} onChange={(event) => setFilter("history", event.target.value)}>
            <option value="">Historial</option>
            <option value="with">Con historial</option>
            <option value="without">Sin historial</option>
          </Select>
            <Select value={filters.key} onChange={(event) => setFilter("key", event.target.value)}>
              <option value="">Todos los tonos</option>
              {keyOptions.map((key) => <option key={key}>{key}</option>)}
            </Select>
            <Select value={filters.otherTheme} onChange={(event) => setFilter("otherTheme", event.target.value)}>
              <option value="">Otros temas</option>
              {themeOptions.map((theme) => <option key={theme}>{theme}</option>)}
            </Select>
            <Select value={filters.capo} onChange={(event) => setFilter("capo", event.target.value)}>
              <option value="">Todos los capos</option>
              {capoOptions.map((capo) => <option key={capo} value={capo}>Capo {capo}</option>)}
            </Select>
            <Select value={filters.music} onChange={(event) => setFilter("music", event.target.value)}>
              <option value="">Revisión musical</option>
              {REVIEW_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </Select>
            <Select value={filters.keynote} onChange={(event) => setFilter("keynote", event.target.value)}>
              <option value="">Revisión Keynote</option>
              {REVIEW_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </Select>
            <Select value={filters.pdf} onChange={(event) => setFilter("pdf", event.target.value)}>
              <option value="">Revisión PDF</option>
              {REVIEW_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </Select>
            <Select value={filters.sung} onChange={(event) => setFilter("sung", event.target.value)}>
              <option value="">Ya se ha cantado</option>
              <option value="si">Sí</option>
              <option value="no">No</option>
            </Select>
            <Select value={filters.format} onChange={(event) => setFilter("format", event.target.value)}>
              <option value="">Todos los formatos</option>
              {formats.map((format) => <option key={format}>{format}</option>)}
            </Select>
            <Select value={filters.keyChange} onChange={(event) => setFilter("keyChange", event.target.value)}>
              <option value="">Cambio de tono</option>
              <option value="si">Con cambio</option>
              <option value="no">Sin cambio</option>
            </Select>
            <Select value={filters.localPdf} onChange={(event) => setFilter("localPdf", event.target.value)}>
              <option value="">Ruta PDF local</option>
              <option value="with">Con ruta PDF local</option>
              <option value="without">Sin ruta PDF local</option>
              <option value="invalid">Ruta PDF local invalida</option>
            </Select>
            <Select value={filters.youtube} onChange={(event) => setFilter("youtube", event.target.value)}>
              <option value="">YouTube</option>
              <option value="with">Con YouTube</option>
              <option value="without">Sin YouTube</option>
            </Select>
            <Select value={filters.spotify} onChange={(event) => setFilter("spotify", event.target.value)}>
              <option value="">Spotify</option>
              <option value="with">Con Spotify</option>
              <option value="without">Sin Spotify</option>
            </Select>
            <Select value={filters.driveLink} onChange={(event) => setFilter("driveLink", event.target.value)}>
              <option value="">Google Drive letra/acordes</option>
              <option value="with">Con link de Google Drive</option>
              <option value="without">Sin link de Google Drive</option>
            </Select>
            <Select value={filters.externalPdf} onChange={(event) => setFilter("externalPdf", event.target.value)}>
              <option value="">PDF/acordes externos</option>
              <option value="with">Con PDF/acordes</option>
              <option value="without">Sin PDF/acordes</option>
            </Select>
            <Select value={filters.missingLinks} onChange={(event) => setFilter("missingLinks", event.target.value)}>
              <option value="">Faltan enlaces</option>
              <option value="missing">Falta algún enlace</option>
              <option value="complete">Completos</option>
            </Select>
          </div>
        </details>}

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            {Object.values(filters).some(Boolean) && <Button variant="subtle" onClick={clearSmartRouteFilter}>Limpiar filtros</Button>}
            {filters.smartPresetLabel ? (
              <button type="button" onClick={clearSmartRouteFilter} className="rounded-full bg-brass/14 px-3 py-1 text-xs font-black text-brass">
                {filters.smartPresetLabel} ×
              </button>
            ) : null}
            {filters.artist ? (
              <button type="button" onClick={clearSmartRouteFilter} className="rounded-full bg-brass/14 px-3 py-1 text-xs font-black text-brass">
                Artista: {filters.artist} x
              </button>
            ) : null}
            {filters.history ? (
              <button type="button" onClick={clearSmartRouteFilter} className="rounded-full bg-brass/14 px-3 py-1 text-xs font-black text-brass">
                {filters.history === "with" ? "Con historial" : "Sin historial"} x
              </button>
            ) : null}
          </div>
          <div className="song-view-controls flex flex-wrap items-center gap-2">
            <Button variant={onlyFav ? "primary" : "secondary"} aria-pressed={onlyFav} onClick={() => setOnlyFav(!onlyFav)}>★ Favoritos · {favorites.size}</Button>
            <Select className="!w-auto" aria-label="Orden del repertorio" value={order} onChange={e => setOrder(e.target.value)}>
              <option value="default">Orden habitual</option><option value="old">Más tiempo sin cantar</option>
              <option value="recent">Más recientes</option><option value="uses">Menos cantados</option>
            </Select>
            <Select aria-label="Vista del repertorio" className="!w-auto" value={compact ? "compact" : isViewer ? "cards" : viewMode}
              onChange={event => {
                const mode = event.target.value;
                setCompact(mode === "compact");
                if (mode !== "compact") {
                  setViewMode(mode);
                  localStorage.setItem("roca-eterna-song-view-mode", mode);
                }
              }}>
              <option value="cards">Tarjetas</option>
              {!isViewer && <option value="list">Lista</option>}
              <option value="compact">Vista compacta</option>
            </Select>
          </div>
        </div>
      </Card>

      {plannedWithoutSong.length ? (
        <Card className="border-brass/25 bg-brass/8">
          <div className="flex items-center gap-2">
            <Music2 className="h-5 w-5 text-brass" />
            <h3 className="font-bold text-ink">Cantos nuevos todavía planificados</h3>
          </div>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {plannedWithoutSong.map((item) => (
              <button
                key={item.id}
                type="button"
                className="rounded-xl border border-ink/10 bg-white/75 p-3 text-left transition hover:border-brass/40 dark:border-white/10 dark:bg-white/5"
                onClick={() => navigate(`${isViewer ? "/servicios" : "/programacion"}?date=${item.plannedDate || ""}`)}
              >
                <p className="font-bold text-ink">{item.songTitle || "Canto nuevo"}</p>
                <p className="mt-1 text-xs font-semibold text-ink/55">{item.plannedDate || "Fecha pendiente"} · Abrir planificación</p>
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      {filteredSongs.length && compact ? (
        <div className="divide-y divide-ink/10 overflow-hidden rounded-2xl border border-ink/10 bg-white">
          {filteredSongs.map(song => <button type="button" key={song.id} onClick={() => navigate("/repertorio/" + song.id)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-brass/10">
            <SongCoverImage song={song} wrapperClassName="h-11 w-11 shrink-0 rounded-xl"/>
            <div className="min-w-0 flex-1"><strong className="block truncate">{song.title}</strong><SongLastSung date={realUsageBySong.get(song.id)?.lastDate} today={historyToday}/></div>
            {!isViewer && <strong>{song.keyWithCapo || song.mainKey}</strong>}
          </button>)}
        </div>
      ) : filteredSongs.length && viewMode === "list" && !isViewer ? (
        <Card className="p-0">
          <div className="overflow-x-auto">
            <table className="min-w-[980px] w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-ink/10 bg-stonewash text-xs uppercase tracking-wide text-ink/45">
                <tr>
                  <th className="px-4 py-3">Titulo</th>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3">Tema</th>
                  <th className="px-4 py-3">Tono</th>
                  <th className="px-4 py-3">Capo</th>
                  <th className="px-4 py-3">Enlaces</th>
                  <th className="px-4 py-3">Revision</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredSongs.map((song) => {
                  const pdfUrl = getSongPdfUrl(song);
                  const youtubeUrl = getSongYoutubeUrl(song);
                  const spotifyUrl = getSongSpotifyUrl(song);
                  const matchLabels = getSearchMatches(song, filters.query);
                  return (
                    <tr key={song.id} className="border-b border-ink/10 last:border-b-0 hover:bg-ink/5">
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-3">
                          <SongCoverImage song={song} wrapperClassName="hidden h-10 w-10 rounded-xl sm:block" />
                          <div className="min-w-0">
                            <Link to={`/repertorio/${song.id}`} className="font-bold text-ink hover:text-brass">{song.title}</Link>
                            {plannedSongIds.has(song.id) ? (
                              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-brass/14 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-brass">
                                <Music2 className="h-2.5 w-2.5" />
                                Canto nuevo
                              </span>
                            ) : null}
                            {song.artistOrSource ? (
                              <button
                                type="button"
                                className="text-left text-xs font-semibold text-ink/50 underline-offset-2 transition hover:text-brass hover:underline"
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  filterByArtist(song.artistOrSource);
                                }}
                              >
                                {song.artistOrSource}
                              </button>
                            ) : (
                              <p className="text-xs text-ink/50">Sin fuente</p>
                            )}
                            <div className="mt-1"><SongLastSung date={realUsageBySong.get(song.id)?.lastDate} today={historyToday} /></div>
                            <SearchMatchStrip matches={matchLabels} />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink/60">{song.category || "--"}</td>
                      <td className="px-4 py-3 text-ink/60">{song.mainTheme || "--"}</td>
                      <td className="px-4 py-3 font-semibold text-ink">{song.mainKey && song.keyWithCapo && song.mainKey !== song.keyWithCapo ? `${song.mainKey} → ${song.keyWithCapo}` : song.mainKey || song.keyWithCapo || "Tono pendiente"}</td>
                      <td className="px-4 py-3 text-ink/60">{Number(song.capo || 0) ? `Capo ${song.capo}` : "Sin capo"}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {pdfUrl ? <a className="rounded-lg bg-brass/12 px-2 py-1 text-xs font-bold text-brass" href={pdfUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>PDF</a> : null}
                          <SongExternalLinks youtubeUrl={youtubeUrl} spotifyUrl={spotifyUrl} songTitle={song.title} onClick={(event) => event.stopPropagation()} />
                          {!pdfUrl && !youtubeUrl && !spotifyUrl ? <span className="text-xs font-semibold text-ink/35">—</span> : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-ink/60">PDF {song.pdfReviewStatus === "completado" ? "✓" : "pendiente"} · Keynote {song.keynoteReviewStatus === "completado" ? "✓" : "pendiente"} · Música {song.musicReviewStatus === "completado" ? "✓" : "pendiente"}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button variant="subtle" onClick={() => navigate(`/repertorio/${song.id}`)}>Ver</Button>
                          {canEdit ? <Button variant="secondary" onClick={() => setEditingSong(song)}>Editar</Button> : null}
                          {canDelete ? <Button variant="danger" onClick={() => handleDelete(song)}>Eliminar</Button> : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : filteredSongs.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredSongs.map((song, index) => {
            const pdfUrl = getSongPdfUrl(song);
            const youtubeUrl = getSongYoutubeUrl(song);
            const spotifyUrl = getSongSpotifyUrl(song);
            const matchLabels = getSearchMatches(song, filters.query);
            return (
              <Card
                key={song.id}
                delay={Math.min(index, 8) * 0.02}
                className="flex cursor-pointer flex-col transition hover:border-brass/35"
                style={songCoverAccentStyle(song)}
                onClick={() => navigate(`/repertorio/${song.id}`)}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <SongCoverImage song={song} wrapperClassName="h-14 w-14 rounded-2xl" />
                    <div className="min-w-0">
                      <Link to={`/repertorio/${song.id}`} className="text-lg font-bold text-ink hover:text-brass" onClick={(event) => event.stopPropagation()}>
                        {song.title}
                      </Link>
                      {plannedSongIds.has(song.id) ? (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brass/14 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-brass">
                          <Music2 className="h-3 w-3" />
                          Canto nuevo
                        </span>
                      ) : null}
                      {song.artistOrSource ? (
                        <button
                          type="button"
                          className="mt-1 block text-left text-sm font-semibold text-ink/55 underline-offset-2 transition hover:text-brass hover:underline"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            filterByArtist(song.artistOrSource);
                          }}
                        >
                          {song.artistOrSource}
                        </button>
                      ) : (
                        <p className="mt-1 text-sm text-ink/55">Sin artista registrado</p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center">{favoriteButton(song.id)}{!isViewer ? <span className="rounded-xl bg-ink px-3 py-1 text-sm font-bold text-white">{song.mainKey || "--"}</span> : null}</div>
                </div>
                <div className="mt-3"><SongLastSung date={realUsageBySong.get(song.id)?.lastDate} today={historyToday} /></div>
                <SearchMatchStrip matches={matchLabels} />
                {!isViewer ? <><div className="mt-4 flex flex-wrap gap-2">
                  {song.category ? <span className="rounded-full bg-ink/7 px-3 py-1 text-xs font-semibold text-ink/60">{song.category}</span> : null}
                  {song.mainTheme ? <span className="rounded-full bg-brass/10 px-3 py-1 text-xs font-semibold text-brass">{song.mainTheme}</span> : null}
                  {song.hasKeyChange ? <span className="rounded-full bg-blue-gray/10 px-3 py-1 text-xs font-semibold text-blue-gray">Cambio de tono</span> : null}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <ReviewBadge label="PDF" value={song.pdfReviewStatus} />
                  <ReviewBadge label="Keynote" value={song.keynoteReviewStatus} />
                  <ReviewBadge label="Música" value={song.musicReviewStatus} />
                </div>
                <p className="mt-4 rounded-2xl bg-ink/5 p-3 text-sm font-semibold text-ink">{toneSummary(song)}</p>
                {song.internalNotes && <p className="mt-4 line-clamp-2 text-sm leading-6 text-ink/58">{song.internalNotes}</p>}</> : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  {pdfUrl ? <a onClick={(event) => event.stopPropagation()} className="inline-flex items-center gap-1 rounded-xl bg-brass/12 px-3 py-2 text-xs font-bold text-brass" href={pdfUrl} target="_blank" rel="noreferrer"><FileText className="h-4 w-4" />PDF</a> : null}
                  <SongExternalLinks youtubeUrl={youtubeUrl} spotifyUrl={spotifyUrl} songTitle={song.title} onClick={(event) => event.stopPropagation()} />
                </div>
                <div className="mt-auto flex items-center justify-between pt-5">
                  <Link to={`/repertorio/${song.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-blue-gray" onClick={(event) => event.stopPropagation()}>
                    Ver detalle <ExternalLink className="h-4 w-4" />
                  </Link>
                  <div className="flex gap-2">
                    {canEdit ? (
                      <Button variant="subtle" className="h-10 w-10 px-0" onClick={(event) => { event.stopPropagation(); setEditingSong(song); }} aria-label="Editar">
                        <Edit3 className="h-4 w-4" />
                      </Button>
                    ) : null}
                    {canDelete ? (
                      <Button variant="danger" className="h-10 w-10 px-0" onClick={(event) => { event.stopPropagation(); handleDelete(song); }} aria-label="Eliminar">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No hay cantos con esos filtros" text="Ajusta la búsqueda o agrega un canto al repertorio." />
      )}

      <Modal open={isAdding || Boolean(editingSong)} title={editingSong ? "Editar canto" : "Agregar canto"} onClose={closeModal} wide>
        <SongForm
          initialSong={editingSong || blankSong}
          themes={themeOptions}
          categoryOptions={getSongCategoryOptions(settings, songs, editingSong?.category)}
          keyPreference={settings.keyPreference || "sharps"}
          onCancel={closeModal}
          onSubmit={async (song) => {
            await saveSong(song);
            closeModal();
          }}
        />
      </Modal>
    </div>
  );
}
