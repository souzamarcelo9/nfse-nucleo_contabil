/** Regras de entrada da Nota Paulistana (puras: sem Firebase, para teste). Lançam Error com mensagem para o usuário. */
import { apenasDigitos, textoLivre, validarCpfCnpj } from "../../util";
import type { EntradaEmissao, Empresa } from "../../types";
import { TIPOS_RETENCAO } from "./retencao";
import { normalizarEndereco, normalizarInscricaoMunicipal } from "../../tomador";

/** Valida o que a Nota Paulistana exige e devolve a entrada normalizada. */
export function validarEntrada(e: EntradaEmissao, empresa: Empresa) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(e.chaveIdempotencia || "")) throw new Error("Identificador da emissão inválido. Recarregue a página.");
  if (empresa.regime !== "nao_optante") throw new Error("A Nota Paulistana atende só Lucro Presumido/Real. Empresa do Simples Nacional emite pelo Emissor Nacional.");
  const im = apenasDigitos(empresa.inscricaoMunicipal);
  if (!im || im.length > 12) throw new Error("Informe a inscrição municipal (CCM) da empresa no cadastro. A Nota Paulistana exige.");
  const doc = apenasDigitos(e.tomador?.cpfCnpj);
  if (doc && !validarCpfCnpj(doc)) throw new Error("CPF/CNPJ do tomador inválido.");
  if (doc && !textoLivre(e.tomador?.nome, 150)) throw new Error("Informe o nome/razão social do tomador.");
  const endereco = normalizarEndereco(e.tomador?.endereco); // na Paulistana o endereço é opcional (a Prefeitura ignora se o tomador é de SP)
  const inscricaoMunicipal = normalizarInscricaoMunicipal(e.tomador?.inscricaoMunicipal);
  const email = String(e.tomador?.email || "").trim().slice(0, 75);
  const valor = Number(e.valor);
  if (!(valor > 0) || valor > 1e9) throw new Error("Valor do serviço inválido.");
  const disc = textoLivre(e.discriminacao, 1000);
  if (!disc) throw new Error("Descreva o serviço prestado (discriminação).");
  const x = e.paulistana;
  if (!x) throw new Error("Dados da Nota Paulistana ausentes.");
  const reg = (v: unknown, n: number, nome: string) => { const t = apenasDigitos(v); if (t.length !== n) throw new Error(`${nome} deve ter ${n} dígitos.`); return t; };
  const aliquota = Number(x.aliquota);
  if (!(aliquota > 0 && aliquota <= 5)) throw new Error("Informe a alíquota do ISS entre 0,01% e 5,00%.");
  const tipoRetencao = String(x.tipoRetencao ?? "0");
  if (!TIPOS_RETENCAO[tipoRetencao]) throw new Error("Tipo de retenção PIS/COFINS/CSLL inválido.");
  if (tipoRetencao !== "0" && doc.length !== 14) throw new Error("Retenção de PIS/COFINS/CSLL só se aplica a tomador pessoa jurídica (CNPJ).");
  const irrfBruto = x.irrfPerc == null || (x.irrfPerc as unknown) === "" ? 0 : Number(String(x.irrfPerc).replace(",", "."));
  if (!Number.isFinite(irrfBruto) || irrfBruto < 0 || irrfBruto > 15) throw new Error("O percentual de IRRF deve estar entre 0 e 15%.");
  const irrfPerc = Math.round(irrfBruto * 100) / 100;
  if (irrfPerc > 0 && doc.length !== 14) throw new Error("Retenção de IRRF só se aplica a tomador pessoa jurídica (CNPJ).");
  return {
    chaveIdempotencia: e.chaveIdempotencia, doc, irrfPerc, nome: textoLivre(e.tomador?.nome, 150), email, inscricaoMunicipal, endereco, disc, valor: Math.round(valor * 100) / 100, issRetido: e.issRetido === true,
    codigoServico: reg(x.codigoServico, 5, "O código do serviço da Prefeitura"), aliquota, tipoRetencao,
    nbs: reg(x.nbs, 9, "O NBS"), cClassTrib: reg(x.cClassTrib, 6, "O cClassTrib"), cIndOp: reg(x.cIndOp, 6, "O cIndOp"),
  };
}

