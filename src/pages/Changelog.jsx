import { Card } from "../components/ui/Card";
import { changelog } from "../data/changelog";

export function Changelog() {
  return (
    <div className="space-y-3">
      {changelog.map((release,index) => (
        <Card key={release.version}>
          <details open={index===0}>
          <summary className="cursor-pointer text-ink">
            <span>
              <span className="text-xs font-bold uppercase tracking-wide text-brass">Versión {release.version}</span>
              <span className="mx-2 text-base font-semibold text-ink">{release.title}</span>
            </span>
            <span className="rounded-full bg-ink/5 px-3 py-1 text-xs font-semibold text-ink/55">{release.date}</span>
          </summary>
          {[release.added, release.changed, release.fixed, release.pending].some((items) => items.length) ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
              <ChangeList title="Agregado" items={release.added} />
              <ChangeList title="Cambiado" items={release.changed} />
              <ChangeList title="Corregido" items={release.fixed} />
              <ChangeList title="Pendiente" items={release.pending} />
            </div>
          ) : null}
          </details>
        </Card>
      ))}
    </div>
  );
}

function ChangeList({ title, items = [] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-2xl bg-ink/5 p-4">
      <p className="font-bold text-ink">{title}</p>
      <ul className="mt-3 space-y-2 text-sm leading-5 text-ink/65">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}
