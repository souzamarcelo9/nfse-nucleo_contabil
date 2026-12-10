/**
 * Regime: NÃO optante pelo Simples Nacional — Lucro Presumido ou Lucro Real (opSimpNac = 1).
 *
 * Regras do Anexo I respeitadas aqui:
 *  - regApTribSN NÃO existe para não optante (só com opSimpNac = 3).
 *  - totTrib é obrigatório e, para não optante, a Sefin recusa indTotTrib e pTotTribSN (E0713, produção 10/12/2026):
 *    vai pTotTrib (% aproximado federal/estadual/municipal — Lei 12.741), configurável por empresa (padrão 0,00).
 *  - pAliq: PROIBIDO quando o município de incidência está "ATIVO" no Sistema Nacional (E0617)
 *    e OBRIGATÓRIO quando não está (E0619). Por isso só é enviado se a empresa tiver
 *    `aliquotaIss` preenchida; em branco, a Sefin aplica a alíquota parametrizada pelo município.
 *  - regEspTrib = 0 (sem regime especial). tribFed igual ao do portal: piscofins CST 01 com alíquotas (0,65/3,00) e
 *    tpRetPisCofins = 0 (não retidos) + vRetIRRF quando houver IRRF retido. CSLL/CP não são informadas.
 */
import { dec2 } from "../util";
import type { Empresa } from "../types";
import type { BlocosRegime } from "./simples-me-epp";

export function blocosNaoOptante(empresa: Pick<Empresa, "aliquotaIss" | "pTotTribFed" | "pTotTribEst" | "pTotTribMun" | "pAliqPis" | "pAliqCofins">, issRetido: boolean, irrf = 0): BlocosRegime {
  const aliq = empresa.aliquotaIss == null || Number(empresa.aliquotaIss) === 0 ? null : Number(empresa.aliquotaIss); // vazio/0 = não enviar
  if (aliq !== null && !(aliq > 0 && aliq <= 5)) throw new Error("Alíquota do ISS inválida: use um valor entre 0,01 e 5,00 (%).");
  const pc = (v: unknown, nome: string) => { const n = Number(v ?? 0); if (!(n >= 0 && n < 100)) throw new Error(`Percentual aproximado de tributos (${nome}) inválido.`); return dec2(n); };
  // Como o portal nacional: PIS/COFINS "não retidos" (tpRet 0) com CST 01 e as alíquotas do regime; IRRF retido quando houver.
  const tribFed = `<tribFed><piscofins><CST>01</CST><pAliqPis>${pc(empresa.pAliqPis ?? 0.65, "PIS")}</pAliqPis><pAliqCofins>${pc(empresa.pAliqCofins ?? 3, "COFINS")}</pAliqCofins><tpRetPisCofins>0</tpRetPisCofins></piscofins>${irrf > 0 ? `<vRetIRRF>${dec2(irrf)}</vRetIRRF>` : ""}</tribFed>`;
  const totTrib = `<totTrib><pTotTrib><pTotTribFed>${pc(empresa.pTotTribFed, "federal")}</pTotTribFed><pTotTribEst>${pc(empresa.pTotTribEst, "estadual")}</pTotTribEst><pTotTribMun>${pc(empresa.pTotTribMun, "municipal")}</pTotTribMun></pTotTrib></totTrib>`;
  return {
    regTrib: `<regTrib><opSimpNac>1</opSimpNac><regEspTrib>0</regEspTrib></regTrib>`,
    trib: `<trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>${issRetido ? 2 : 1}</tpRetISSQN>${aliq !== null ? `<pAliq>${dec2(aliq)}</pAliq>` : ""}</tribMun>${tribFed}${totTrib}</trib>`,
  };
}

/** Normaliza a alíquota digitada no cadastro: vazio → 0 (= não enviar); senão 0,01 a 5,00. Lança Error se inválida. */
export function normalizarAliquotaIss(bruto: unknown): number {
  const t = String(bruto ?? "").replace(",", ".").trim();
  if (t === "") return 0;
  const v = Number(t);
  if (v === 0) return 0; // 0 = em branco (é como o valor fica guardado quando o campo é limpo)
  if (!(v > 0 && v <= 5)) throw new Error("A alíquota do ISS deve ficar entre 0,01% e 5,00%, ou em branco para usar a do município.");
  return Math.round(v * 100) / 100;
}
