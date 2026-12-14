/** IBS/CBS (Reforma Tributária) e NBS no Emissor Nacional — configuração da empresa e imóvel da operação.
 * Estrutura conferida com uma NFS-e autorizada pelo portal nacional (EmissorWeb 1.6.0, 03/12/2026): cServ/cNBS e, no fim da
 * infDPS, o grupo IBSCBS (finNFSe, indFinal, cIndOp, tpOper, indDest, imovel, valores/trib/gIBSCBS CST + cClassTrib). */
import { apenasDigitos, textoLivre } from "./util";
import type { ConfigIbsCbs, ImovelNota } from "./types";

/** Valores usados pelo portal para corretagem/intermediação de imóveis (item 10.05.01). Confirmar com a contabilidade. */
export const IBSCBS_IMOBILIARIA: ConfigIbsCbs = { ativo: true, nbs: "110012100", cst: "200", cClassTrib: "200046", cIndOp: "020301", tpOper: "1" };
export const IBSCBS_VAZIO: ConfigIbsCbs = { ativo: false, nbs: "", cst: "", cClassTrib: "", cIndOp: "", tpOper: "1" };

export function normalizarConfigIbsCbs(raw: any): ConfigIbsCbs {
  const dig = (v: unknown, n: number, nome: string) => { const d = apenasDigitos(v as string); if (d.length !== n) throw new Error(`${nome}: informe ${n} dígitos.`); return d; };
  // O NBS vale por si só (a nota do portal pode levar NBS sem o grupo IBS/CBS): é guardado mesmo com o IBS/CBS desligado.
  if (!raw || raw.ativo !== true) { const n = apenasDigitos(raw?.nbs); if (n && n.length !== 9) throw new Error("NBS: informe 9 dígitos."); return { ...IBSCBS_VAZIO, nbs: n }; }
  const tpOper = String(raw.tpOper || "1");
  if (!/^[1-5]$/.test(tpOper)) throw new Error("Tipo de operação (tpOper) deve ser de 1 a 5.");
  return { ativo: true, nbs: dig(raw.nbs, 9, "NBS"), cst: dig(raw.cst, 3, "CST do IBS/CBS"), cClassTrib: dig(raw.cClassTrib, 6, "Classificação tributária (cClassTrib)"), cIndOp: dig(raw.cIndOp, 6, "Indicador da operação (cIndOp)"), tpOper };
}

/** Indicadores de operação ligados a imóvel (grupo 02 da tabela IndOp, Anexo C): a Sefin exige o grupo imovel (E0932). */
export const exigeImovel = (cfg?: Pick<ConfigIbsCbs, "ativo" | "cIndOp">, semIbsCbs = false): boolean => !!cfg?.ativo && !semIbsCbs && /^02/.test(cfg.cIndOp || "");

/** Imóvel da operação: CIB (8 caracteres) OU endereço (CEP, logradouro, número, bairro). Vazio = sem imóvel. */
export function normalizarImovel(raw: any): ImovelNota | undefined {
  if (!raw) return undefined;
  const cib = String(raw.cib || "").trim().toUpperCase();
  const cep = apenasDigitos(raw.cep), logradouro = textoLivre(raw.logradouro, 125), numero = textoLivre(raw.numero, 60), bairro = textoLivre(raw.bairro, 60), complemento = textoLivre(raw.complemento, 156);
  const algumEndereco = !!(cep || logradouro || bairro);
  if (!cib && !algumEndereco) return undefined;
  if (cib) {
    if (cib.length !== 8) throw new Error("O CIB (Cadastro Imobiliário Brasileiro) tem 8 caracteres.");
    return { cib, cep: "", logradouro: "", numero: "", bairro: "" };
  }
  const faltas = [cep.length !== 8 && "CEP", !logradouro && "logradouro", !numero && "número", !bairro && "bairro"].filter(Boolean);
  if (faltas.length) throw new Error(`Endereço do imóvel incompleto: informe ${faltas.join(", ")} (ou o CIB).`);
  return { cep, logradouro, numero, bairro, ...(complemento ? { complemento } : {}) };
}
