/** Conferência para vincular o XML de uma NFS-e emitida no portal do governo a uma nota rejeitada do painel. Módulo puro. */
import { apenasDigitos } from "./util";

export interface NotaParaVinculo { status?: string; emissor?: string; empresaCnpj?: string; ambiente?: string; valor?: number; tomador?: { cpfCnpj?: string } }
export interface NfseLida { chave: string; numero: string; ambiente: string; valorServico: number; prestador: { cnpj: string }; tomador: { doc: string } }

/** Devolve a mensagem de erro, ou null se o XML corresponde à nota. */
export function conferirVinculo(nota: NotaParaVinculo, r: NfseLida): string | null {
  if (nota.emissor === "paulistana") return "Notas da Nota Paulistana não podem ser vinculadas por XML do Emissor Nacional.";
  if (nota.status !== "rejeitada" && nota.status !== "erro") return "Só é possível vincular o XML a uma nota rejeitada ou com falha.";
  if (apenasDigitos(r.prestador.cnpj) !== apenasDigitos(nota.empresaCnpj)) return "O prestador do XML não é a empresa desta nota.";
  if (nota.ambiente && r.ambiente && nota.ambiente !== r.ambiente) return `O XML é de ${r.ambiente === "producao" ? "produção" : "produção restrita"}, mas a nota é de ${nota.ambiente === "producao" ? "produção" : "produção restrita"}.`;
  const tNota = apenasDigitos(nota.tomador?.cpfCnpj), tXml = apenasDigitos(r.tomador.doc);
  if (tNota && tNota !== tXml) return "O tomador do XML (CPF/CNPJ) é diferente do tomador desta nota.";
  if (Math.abs((nota.valor ?? 0) - r.valorServico) > 0.005) return `O valor do XML (R$ ${r.valorServico.toFixed(2).replace(".", ",")}) é diferente do valor desta nota.`;
  return null;
}
