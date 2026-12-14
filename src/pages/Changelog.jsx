import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "../components/ui/Card";
import { appBuildVersion, appVersion, changelog } from "../data/changelog";
import { compareVersions, fetchLatestVersion } from "../services/appUpdate";

export function Changelog() {
  const [latestVersion, setLatestVersion] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchLatestVersion()
      .then((result) => {
        if (!cancelled) setLatestVersion(result);
      })
      .catch(() => {
        if (!cancelled) setLatestVersion(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
          <History className="h-5 w-5 text-brass" />
          <div>
            <h2 className="text-xl font-bold text-ink">Actualizaciones</h2>
            <p className="text-sm text-ink/55">Novedades y cambios por versión</p>
          </div>
          </div>
          <dl className="grid gap-2 rounded-2xl bg-ink/5 p-3 text-sm sm:min-w-72">
            <div className="flex justify-between gap-3">
              <dt className="text-ink/55">Instalada</dt>
              <dd className="font-semibold text-ink">{appVersion}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink/55">Disponible</dt>
              <dd className="font-semibold text-ink">{latestVersion?.displayVersion || "Por comprobar"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink/55">Estado</dt>
              <dd className="font-semibold text-ink">{!latestVersion?.version ? "sin verificar" : compareVersions(latestVersion.version, appBuildVersion) > 0 ? "actualización disponible" : "actualizado"}</dd>
            </div>
          </dl>
        </div>
      </Card>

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
