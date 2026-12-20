"""Generate per-book meaning indexes. Values are internal weights, not probabilities."""
from encode_theology import work, root, norm, read, encode, np, json
raw = (root/"src/data/theology.js").read_text("utf8")
doctrines, profiles = (json.loads(t.split(" = ",1)[1].strip()) for t in raw.split("// Context")[0].strip().rstrip(";").split(";\n\n"))
assert [p['file'] for p in profiles] == list(read(work/'lines.json'))
vectors = encode([d["message"] for d in doctrines.values()] + [p["summary"] for p in profiles])
topics = vectors[:len(doctrines)]
songs = norm(.55*np.load(work/"songs.npy") + .45*vectors[len(doctrines):])
verses = np.load(work/"verses.npy")
verses, topics, songs = (norm(x-x.mean(0)) for x in (verses,topics,songs))
dest = root/"public/affinity-v1"
dest.mkdir(exist_ok=True)
def top(row, k):
    return [[int(i),round(float(row[i])*100)] for i in np.argsort(-row)[:k]]
offset = 0
for i in range(1,67):
    chapters = []
    for chapter in read(root/f"public/rv1909/{i}.json"):
        v = verses[offset:offset+len(chapter)]
        offset += len(chapter)
        # Include immediate context without crossing chapter boundaries.
        contextual = norm(np.array([.72*x+.28*v[max(0,j-2):j+3].mean(0) for j,x in enumerate(v)]))
        ts, ss = contextual@topics.T, contextual@songs.T
        chapters.append([[top(t,2),top(s,10)] for t,s in zip(ts,ss)])
    (dest/f"{i}.json").write_text("[\n"+",\n".join(json.dumps(c,separators=(",",":")) for c in chapters)+"\n]\n","utf8")
assert offset == len(verses)
print(offset)
