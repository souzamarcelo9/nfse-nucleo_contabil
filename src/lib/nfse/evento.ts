/** Grupo "Atividade/Evento" (atvEvento) da DPS — módulo puro, usado no navegador e no servidor. */
import { apenasDigitos, textoLivre } from "./util";
import { normalizarEndereco } from "./tomador";
import type { AtvEvento, EnderecoTomador } from "./types";

export const EVENTO_VAZIO: AtvEvento = { nome: "", dtIni: "", dtFim: "", idAtvEvt: "", endereco: undefined };

/** Item 12 da lista (diversões, lazer, entretenimento) exige o grupo (E0390); fora dele só o 99.01.01 pode informá-lo (E0392). */
export const eventoObrigatorio = (s?: { it: number; g: string | null } | null) => !!s && s.g === "atvEvento";
export const eventoPermitido = (s?: { c: string; it: number; g: string | null } | null) => !!s && (s.g === "atvEvento" || s.c === "990101");

const dataValida = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"));

/** Normaliza e valida. Lança Error com mensagem para o usuário. */
export function normalizarEvento(e: Partial<AtvEvento> | undefined | null): AtvEvento {
  const nome = textoLivre(e?.nome, 255);
  if (!nome) throw new Error("Informe o nome do evento.");
  const dtIni = String(e?.dtIni || ""), dtFim = String(e?.dtFim || "");
  if (!dataValida(dtIni) || !dataValida(dtFim)) throw new Error("Informe a data de início e a de fim do evento.");
  if (dtFim < dtIni) throw new Error("A data de fim do evento não pode ser anterior à de início.");
  const id = textoLivre(e?.idAtvEvt, 30);
  if (id) return { nome, dtIni, dtFim, idAtvEvt: id };
  const end = normalizarEndereco(e?.endereco);
  const falta = !end ? ["CEP", "logradouro", "bairro"] : [!end.cep && "CEP", !end.logradouro && "logradouro", !end.bairro && "bairro", !end.codigoMunicipio && "município (código IBGE)"].filter(Boolean) as string[];
  if (falta.length) throw new Error(`Identifique o local do evento: informe o código do evento da prefeitura ou o endereço (falta ${falta.join(", ")}).`);
  return { nome, dtIni, dtFim, endereco: end as EnderecoTomador };
}

/** Município (IBGE) onde o evento acontece, quando informado pelo endereço: vira o local da prestação. */
export const municipioDoEvento = (e?: AtvEvento): string => (e?.endereco ? apenasDigitos(e.endereco.codigoMunicipio) : "");
