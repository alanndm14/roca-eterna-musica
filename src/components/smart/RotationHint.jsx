import { rotationLabel } from "../../services/planning";
import { getRotationServiceLabel } from "../../services/rotationStats";
import { proximityLabel } from "../../services/orderProposal";

const short=date=>date.split("-").reverse().join("/");
export function RotationHint({use,nearby}) {
  const [label,color]=rotationLabel(use);
  const other=new Set([...(nearby || [])].filter(n=>n>0 || (n===0 && use?.days!==0)));
  return <span className="block text-xs font-semibold leading-5">
    <span className={color}>{label}{use && " · "+short(use.date)+" · "+getRotationServiceLabel(use.service)+(use.planned ? " (programado)" : "")}</span>
    {!!other.size && <span className="block text-red-700 dark:text-red-300">También programado · {proximityLabel(other)}</span>}
  </span>;
}
export function RotationHelp({date}) {
  return <details className="my-2 text-xs text-ink dark:!text-white">
    <summary className="cursor-pointer py-1 font-semibold">¿Cómo se cuentan los días?</summary>
    <p className="mb-1">Desde el servicio anterior con ese canto hasta {date ? short(date) : "la fecha que elijas"}. Se excluyen los servicios de Jóvenes. Si el servicio anterior aún no termina, aparece como programado. Los avisos posteriores se muestran aparte.</p>
    <p><b className="text-red-700 dark:text-red-300">Rojo 0–14</b> · <b className="text-amber-800 dark:text-amber-300">Ámbar 15–30</b> · <b className="text-emerald-700 dark:text-emerald-300">Verde 31–90</b> · <b className="text-blue-700 dark:text-blue-300">Azul 91 o más</b> · Gris sin registro.</p>
  </details>;
}
