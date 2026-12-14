import React from "react";
import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate, getServiceDisplayLabel } from "./dateUtils";
import { resolveScheduleSongs } from "./scheduleSongSync";

export { getServiceDisplayLabel };

const monthNames = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const titleCase = (value = "") => value ? value.charAt(0).toUpperCase() + value.slice(1) : "";

const styles = StyleSheet.create({
  page: {
    padding: 32,
    paddingBottom: 56,
    fontFamily: "Helvetica",
    color: "#193c3a",
    backgroundColor: "#ffffff"
  },
  header: {
    borderBottom: "2px solid #195950",
    paddingBottom: 16,
    marginBottom: 18
  },
  church: {
    fontSize: 15,
    fontWeight: 700,
    letterSpacing: 1
  },
  app: {
    marginTop: 4,
    fontSize: 11,
    color: "#84622e",
    textTransform: "uppercase"
  },
  title: {
    marginTop: 10,
    fontSize: 19,
    fontWeight: 700
  },
  metaGrid: {
    display: "flex",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12
  },
  meta: {
    width: "48%",
    backgroundColor: "#f3f7f5",
    padding: 8,
    border: "1px solid #e6dfd1",
    borderRadius: 8,
    fontSize: 9
  },
  label: {
    color: "#777",
    marginBottom: 3,
    textTransform: "uppercase"
  },
  song: {
    marginTop: 8,
    padding: 10,
    border: "1px solid #e6dfd1",
    borderRadius: 10,
    backgroundColor: "#ffffff"
  },
  songTitleRow: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10
  },
  songTitle: {
    fontSize: 12,
    fontWeight: 700
  },
  badge: {
    fontSize: 8,
    padding: 4,
    color: "#8b6a31",
    backgroundColor: "#f3ead8",
    borderRadius: 6
  },
  details: {
    marginTop: 7,
    fontSize: 9,
    lineHeight: 1.5,
    color: "#333"
  },
  links: {
    marginTop: 8,
    display: "flex",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    fontSize: 9
  },
  link: {
    color: "#195950",
    textDecoration: "underline"
  },
  notes: {
    marginTop: 7,
    fontSize: 9,
    color: "#555"
  },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    borderTop: "1px solid #e6dfd1",
    paddingTop: 8,
    fontSize: 8,
    color: "#777"
  }
});

function cleanFileName(value = "") {
  return String(value || "servicio")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getServiceDownloadFileName(schedule) {
  const date = schedule?.date ? new Date(`${schedule.date}T00:00:00`) : new Date();
  const day = date.getDate();
  const month = titleCase(monthNames[date.getMonth()] || "Servicio");
  const year = date.getFullYear();

  if (schedule?.serviceType === "domingo-manana") return `${month} ${day} am.pdf`;
  if (schedule?.serviceType === "domingo-tarde") return `${month} ${day} pm.pdf`;
  if (schedule?.serviceType === "miercoles-oracion") return `${month} ${day}.pdf`;

  const rawLabel = schedule?.serviceLabel || schedule?.type || "Servicio especial";
  const withYear = /\b20\d{2}\b/.test(rawLabel) ? rawLabel : `${rawLabel} ${year}`;
  return `${cleanFileName(withYear)}.pdf`;
}

export const getServiceFileName = getServiceDownloadFileName;

export function buildServiceSongs(schedule, songs, keyPreference = "sharps") {
  return resolveScheduleSongs(schedule, songs, keyPreference);
}

function ServiceSong({ song }) {
  const notes = song.entry?.notes || song.notes;
  const pdfUrl = song.pdfUrl && /^\.?\//.test(song.pdfUrl) && typeof window !== "undefined"
    ? new URL(song.pdfUrl, window.location.href).href : song.pdfUrl;
  const toneText = song.capo > 0
    ? `Capo ${song.capo} · Suena en ${song.keyWithCapo || song.mainKey || "--"}${song.mainKey ? ` · Tono base: ${song.mainKey}` : ""}`
    : `Sin capo · Tono ${song.mainKey || song.keyWithCapo || "--"}`;

  return (
    <View style={styles.song} wrap={false}>
      <View style={styles.songTitleRow}>
        <Text style={styles.songTitle}>{song.index}. {song.title}</Text>
        {song.hasKeyChange ? <Text style={styles.badge}>Cambio de tono</Text> : null}
      </View>
      <Text style={styles.details}>{toneText}</Text>
      {notes ? <Text style={styles.notes}>Notas: {notes}</Text> : null}
      <View style={styles.links}>
        {pdfUrl ? <Link src={pdfUrl} style={styles.link}>PDF de letra y acordes</Link> : <Text>Sin PDF registrado</Text>}
        {song.youtubeUrl ? <Link src={song.youtubeUrl} style={styles.link}>YouTube</Link> : null}
        {song.spotifyUrl ? <Link src={song.spotifyUrl} style={styles.link}>Spotify</Link> : null}
        {song.externalChordsUrl ? <Link src={song.externalChordsUrl} style={styles.link}>Acordes externos</Link> : null}
      </View>
    </View>
  );
}

export function ServiceSheetDocument({ schedule, songs, settings }) {
  const serviceSongs = buildServiceSongs(schedule, songs, settings?.keyPreference || "sharps");
  return (
    <Document title={getServiceDownloadFileName(schedule).replace(".pdf", "")}>
      <Page size="LETTER" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.church}>{settings?.churchName || "Roca Eterna"}</Text>
          <Text style={styles.app}>{settings?.appName || "Roca Eterna Música"}</Text>
          <Text style={styles.title}>Hoja del servicio · {getServiceDisplayLabel(schedule)}</Text>
          <View style={styles.metaGrid}>
            <View style={styles.meta}><Text style={styles.label}>Fecha</Text><Text>{formatDate(schedule?.date)}</Text></View>
            <View style={styles.meta}><Text style={styles.label}>Hora</Text><Text>{schedule?.time || "Sin hora"}</Text></View>
            <View style={styles.meta}><Text style={styles.label}>Líder de adoración</Text><Text>{schedule?.leader || "Pendiente"}</Text></View>
            <View style={styles.meta}><Text style={styles.label}>Cantos</Text><Text>{serviceSongs.length}</Text></View>
          </View>
        </View>
        {serviceSongs.map((song) => <ServiceSong key={`${song.index}-${song.title}`} song={song} />)}
        {schedule?.generalNotes ? <Text style={styles.notes}>Notas generales: {schedule.generalNotes}</Text> : null}
        <Text style={styles.footer} fixed render={({pageNumber,totalPages}) => (settings?.appName || "Roca Eterna Música") + "   ·   " + getServiceDisplayLabel(schedule) + "   ·   " + pageNumber + " / " + totalPages} />
      </Page>
    </Document>
  );
}
