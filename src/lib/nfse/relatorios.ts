import { lerNfse, type ResumoNfse } from "./xml/ler-nfse";

export interface LinhaRelatorio {
  id: string; numero: string; data: string; competencia: string; empresaNome: string; empresaCnpj: string; ambiente: string;
  tomador: string; tomadorDoc: string; cTribNac: string; servico: string; valor: number; cancelada: boolean;
  iss: number; ibs: number; cbs: number; temIbsCbs: boolean; origem: string;
}

/** Converte notas do Firestore em linhas de relatório lendo os tributos do XML devolvido pela Sefin. */
export function montarLinhas(notas: any[]): LinhaRelatorio[] {
  const out: LinhaRelatorio[] = [];
  for (const n of notas) {
    if (n.status !== "autorizada" && n.status !== "cancelada") continue;
    let r: ResumoNfse | null = null;
    if (n.xmlNfse) { try { r = lerNfse(String(n.xmlNfse)); } catch { r = null; } }
    const d: Date | null = n.criadoEm?.toDate ? n.criadoEm.toDate() : null;
    out.push({
      id: n.id, numero: n.numeroNfse || "", data: d ? new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 10) : "",
      competencia: (r?.competencia || n.competencia || "").slice(0, 10), empresaNome: n.empresaNome || "", empresaCnpj: n.empresaCnpj || "", ambiente: n.ambiente || "",
      tomador: n.tomador?.nome || "Não identificado", tomadorDoc: n.tomador?.cpfCnpj || "", cTribNac: n.servico?.cTribNac || "", servico: n.servico?.descricao || "",
      valor: Number(n.valor) || 0, cancelada: n.status === "cancelada",
      iss: r?.iss.valor || 0, ibs: r?.ibscbs?.vIBS || 0, cbs: r?.ibscbs?.vCBS || 0, temIbsCbs: !!r?.ibscbs, origem: n.origem === "importada" ? "importada" : "portal",
    });
  }
  return out;
}

export interface Agrupado { chave: string; rotulo: string; qtd: number; valor: number; iss: number; ibs: number; cbs: number }
export function agrupar(linhas: LinhaRelatorio[], por: (l: LinhaRelatorio) => [string, string]): Agrupado[] {
  const m = new Map<string, Agrupado>();
  for (const l of linhas) {
    if (l.cancelada) continue;
    const [k, rot] = por(l);
    const g = m.get(k) || { chave: k, rotulo: rot, qtd: 0, valor: 0, iss: 0, ibs: 0, cbs: 0 };
    g.qtd++; g.valor += l.valor; g.iss += l.iss; g.ibs += l.ibs; g.cbs += l.cbs; m.set(k, g);
  }
  return [...m.values()];
}

const br = (n: number) => n.toFixed(2).replace(".", ",");
const cel = (v: string | number) => { const s = String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** CSV com BOM e ';' (abre direto no Excel em português). */
export function gerarCsv(linhas: LinhaRelatorio[]): string {
  const cab = ["Número", "Data emissão", "Competência", "Empresa", "CNPJ empresa", "Ambiente", "Tomador", "CPF/CNPJ tomador", "Serviço (cód.)", "Serviço", "Valor do serviço", "ISS", "IBS", "CBS", "IBS/CBS destacados", "Situação", "Origem"];
  const rows = linhas.map((l) => [l.numero, l.data, l.competencia, l.empresaNome, l.empresaCnpj, l.ambiente === "producao" ? "Produção" : "Produção restrita", l.tomador, l.tomadorDoc, l.cTribNac, l.servico, br(l.valor), br(l.iss), br(l.ibs), br(l.cbs), l.temIbsCbs ? "Sim" : "Não", l.cancelada ? "Cancelada" : "Autorizada", l.origem].map(cel).join(";"));
  return "﻿" + [cab.join(";"), ...rows].join("\r\n");
}
