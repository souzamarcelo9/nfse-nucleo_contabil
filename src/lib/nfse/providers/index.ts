import { municipioPorIbge } from "../municipios";
import { provedorNacional } from "./nacional";
import type { ProvedorNfse } from "./types";

const PROVEDORES: Record<string, ProvedorNfse> = {
  nacional: provedorNacional,
};

/** Provedor de emissão responsável pelo município (hoje: Sefin Nacional). */
export function provedorDoMunicipio(ibge: string): ProvedorNfse {
  const p = PROVEDORES[municipioPorIbge(ibge).provedor];
  if (!p) throw new Error(`Provedor de emissão não encontrado para o município ${ibge}.`);
  return p;
}
