/** Retenções padrão de um cliente (tomador): pré-carregam a emissão — hospital retém, pessoa física não. */
import { TIPOS_RETENCAO } from "./providers/paulistana/retencao";

export interface RetencoesCliente { issRetido: boolean; irrfPerc: number | null; tipoRetencao: string | null }

/** Normaliza o que vem do formulário. Sem nenhuma retenção marcada devolve null (cliente sem padrão: vale o da empresa). */
export function normalizarRetencoesCliente(raw: any): RetencoesCliente | null {
  if (!raw) return null;
  const issRetido = raw.issRetido === true;
  const bruto = raw.irrfPerc == null || raw.irrfPerc === "" ? null : Number(String(raw.irrfPerc).replace(",", "."));
  if (bruto !== null && (!Number.isFinite(bruto) || bruto < 0 || bruto > 15)) throw new Error("O percentual de IRRF deve estar entre 0 e 15%.");
  const tipo = raw.tipoRetencao == null || raw.tipoRetencao === "" ? null : String(raw.tipoRetencao);
  if (tipo !== null && !TIPOS_RETENCAO[tipo]) throw new Error("Tipo de retenção de PIS/COFINS/CSLL inválido.");
  if (!issRetido && bruto === null && tipo === null) return null;
  return { issRetido, irrfPerc: bruto === null ? null : Math.round(bruto * 100) / 100, tipoRetencao: tipo };
}
