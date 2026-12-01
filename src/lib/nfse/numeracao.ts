import type { Ambiente, Empresa } from "./types";

/** Série própria do portal (a série 1 é a do Doctor Jads e a 900 é a do portal do governo). */
export const SERIE_NUCLEO = "10";
export const serieDaEmpresa = (e: Pick<Empresa, "serieDps">) => String(Number(e.serieDps) || Number(SERIE_NUCLEO));
/** Série 1 mantém o contador antigo (sem série no nome) por compatibilidade. */
export const idContador = (ambiente: Ambiente, serie: string) => (Number(serie) === 1 ? `nfse_${ambiente}` : `nfse_${ambiente}_${Number(serie)}`);
