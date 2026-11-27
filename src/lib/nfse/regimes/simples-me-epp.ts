/**
 * Regime: optante pelo Simples Nacional, ME/EPP (opSimpNac = 3).
 *
 * Regras do Anexo I (leiaute e regras de negócio da DPS) respeitadas aqui —
 * todas validadas em produção restrita:
 *  - regApTribSN obrigatório para ME/EPP (E0166); 1 = tudo apurado pelo SN.
 *  - pAliq NÃO é informado quando a apuração é pelo SN (E0600).
 *  - totTrib obrigatório; para ME/EPP só vale pTotTribSN (E0712 veta indTotTrib).
 *  - regEspTrib = 0 quando a apuração é pelo SN (E0175).
 *  - sem dedução/redução/benefício municipal para quem apura pelo SN.
 *  - IBS/CBS só é aceito a partir da competência 01/01/2027 (E0850) — não vai.
 *
 * Para suportar outro regime (MEI, Lucro Presumido/Real), crie um módulo com
 * a mesma interface e registre-o em `regimes/index.ts`.
 */
import { dec2 } from "../util";
import type { Empresa } from "../types";

export interface BlocosRegime {
  regTrib: string; // dentro de <prest>
  trib: string; // dentro de <valores>
}

export function blocosSimplesMeEpp(empresa: Pick<Empresa, "regApTribSN" | "pTotTribSN">, issRetido: boolean): BlocosRegime {
  const regAp = Number(empresa.regApTribSN) || 1;
  const pTot = Number(empresa.pTotTribSN);
  if (!(pTot >= 0 && pTot < 100)) throw new Error("Percentual aproximado de tributos do Simples (pTotTribSN) inválido.");
  return {
    regTrib: `<regTrib><opSimpNac>3</opSimpNac><regApTribSN>${regAp}</regApTribSN><regEspTrib>0</regEspTrib></regTrib>`,
    trib: `<trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>${issRetido ? 2 : 1}</tpRetISSQN></tribMun><totTrib><pTotTribSN>${dec2(pTot)}</pTotTribSN></totTrib></trib>`,
  };
}
