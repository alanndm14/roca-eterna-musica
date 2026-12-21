import { useCallback, useState } from "react";

export function useSelection(profile, songs) {
  const key = "roca:consult:" + (profile?.uid || profile?.email || "demo");
  const [available, setAvailable] = useState(true);
  const [value, setValue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key) || "{}") || {};
    } catch { return {}; }
  });
  const change = useCallback(next => {
    setValue(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      sessionStorage.removeItem(key);
      setAvailable(true);
    } catch { setAvailable(false); }
  }, [key]);
  const valid = new Set(songs.filter(s=>!s.deleted && s.active!==false).map(s=>s.id));
  const ids = [...new Set(Array.isArray(value.ids) ? value.ids : [])].filter(id=>valid.has(id));
  const saved = {...value,ids};
  const toggle = id => {
    const sources = {...saved.sources};
    delete sources[id];
    change({...saved,sources,ids:ids.includes(id) ? ids.filter(i=>i!==id) : [...ids,id]});
  };
  return { saved, change, available, toggle };
}
