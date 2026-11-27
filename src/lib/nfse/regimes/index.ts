import type { Empresa, RegimeId } from "../types";
import { blocosSimplesMeEpp, type BlocosRegime } from "./simples-me-epp";

type Construtor = (empresa: Empresa, issRetido: boolean) => BlocosRegime;

export const REGIMES: Record<RegimeId, { rotulo: string; construir: Construtor }> = {
  simples_me_epp: {
    rotulo: "Simples Nacional — ME/EPP",
    construir: (e, retido) => blocosSimplesMeEpp(e, retido),
  },
};

export function blocosDoRegime(empresa: Empresa, issRetido: boolean): BlocosRegime {
  const r = REGIMES[empresa.regime];
  if (!r) throw new Error(`Regime tributário "${empresa.regime}" ainda não é suportado.`);
  return r.construir(empresa, issRetido);
}
