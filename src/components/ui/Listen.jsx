import { youtubeId } from "../../services/planning";
import { Play } from "lucide-react";

export function Listen({ songs }) {
  const ids = songs.map(song => youtubeId(song.youtubeUrl)).filter(Boolean);
  if (!ids.length) return null;
  const url = ids.length === 1 ? "https://www.youtube.com/watch?v=" + ids[0] : "https://www.youtube.com/watch_videos?video_ids=" + ids.join(",");
  return <a href={url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-100 px-4 text-sm font-bold !text-zinc-950">
    <Play size={16}/> Escuchar en YouTube · {ids.length}/{songs.length}
  </a>;
}
