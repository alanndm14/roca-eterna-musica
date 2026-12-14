import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { downloadBlob } from "./mergeServicePdfs";
import { lyricSlides } from "./planning";

const styles = StyleSheet.create({
  page: {
    padding: 42,
    fontFamily: "Helvetica",
    fontSize: 11,

    color: "#193c3a",
    paddingBottom: 56
  },
  songBlock: {
    marginBottom: 20
  },
  title: {
    fontSize: 18,
    fontWeight: 700,
    marginBottom: 6
  },
  meta: {
    fontSize: 9,
    color: "#6b6b6b",
    marginBottom: 12
  },
  sectionLabel: {
    fontSize: 9,
    fontWeight: 700,
    color: "#84622e",
    textTransform: "uppercase",
    marginBottom: 4
  },
  lyrics: {
    lineHeight: 1.45,
    whiteSpace: "pre-wrap",
    marginBottom: 12
  },
  empty: {
    color: "#777777",
    fontStyle: "italic"
  }
});

function sanitizeFileName(value = "archivo") {
  return String(value || "archivo")
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "archivo";
}

function getSongPdfIndexedText(song = {}) {
  return String(song.pdfSearchText || song.pdfOcrText || song.pdfText || "").trim();
}

function getSongLyricsSections(song = {}) {
  const manual = song.lyricsSections?.filter(section => section.text?.trim());
  if (manual?.length) return manual;
  const indexedText = getSongPdfIndexedText(song);
  if (!indexedText) return [];
  return [{ type: song.pdfOcrText ? "Texto OCR del PDF" : "Texto indexado del PDF", text: indexedText }];
}

function SongLyricsBlock({ song, first = false }) {
  const sections = getSongLyricsSections(song);
  return (
    <View style={styles.songBlock} break={!first}>
      <Text style={styles.title}>{song.title || "Canto sin título"}</Text>
      {song.artistOrSource ? <Text style={styles.meta}>{song.artistOrSource}</Text> : null}
      {sections.length ? (
        sections.map((section, index) => (
          <View key={`${section.type}-${index}`}>
            {section.type ? <Text style={styles.sectionLabel}>{section.type}</Text> : null}
            <Text style={styles.lyrics}>{section.text}</Text>
          </View>
        ))
      ) : (
        <Text style={styles.empty}>Sin texto de PDF indexado.</Text>
      )}
    </View>
  );
}

function LyricsDocument({ songs = [] }) {
  return (
    <Document>
      <Page size="LETTER" style={styles.page} wrap>
        {songs.map((song, index) => (
          <SongLyricsBlock key={song.id || `${song.title}-${index}`} song={song} first={index === 0} />
        ))}
        <Text fixed style={{position:"absolute",top:750,height:22,left:42,right:42,fontSize:9,color:"#195950",borderTop:"1px solid #cad7d3",paddingTop:6}}
          render={({pageNumber,totalPages})=>"Roca Eterna Música    ·    Letras    ·    "+pageNumber+" / "+totalPages} />
      </Page>
    </Document>
  );
}

export async function downloadProjection(song) {
  const slides = lyricSlides(song.lyricsSections || []);
  if (!slides.length) return;
  const blob = await pdf(<Document title={song.title}>
    {slides.map((text,i) => <Page key={i} size={[1280,720]} wrap={false} style={{backgroundColor:"#101012", color:"#ffffff", justifyContent:"center", padding:64}}>
      <Text style={{fontSize:Math.min(60, 1100/Math.max(...text.split("\n").map(l => l.length))), fontFamily:"Helvetica-Bold", textAlign:"center", lineHeight:1.4}}>{text}</Text>
    </Page>)}
  </Document>).toBlob();
  downloadBlob(blob, "Proyección - " + sanitizeFileName(song.title) + ".pdf");
}

export async function downloadSongLyricsPdf(song = {}) {
  const blob = await pdf(<LyricsDocument songs={[song]} />).toBlob();
  downloadBlob(blob, `Letra de ${sanitizeFileName(song.title || "canto")}.pdf`);
}

export async function downloadRepertoireLyricsPdf(songs = []) {
  const sortedSongs = [...(Array.isArray(songs) ? songs : [])]
    .filter((song) => song && !song.deleted)
    .sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "es", { sensitivity: "base" }));
  const blob = await pdf(<LyricsDocument songs={sortedSongs} />).toBlob();
  downloadBlob(blob, `Letras del repertorio Roca Eterna.pdf`);
}
