import "server-only";
import { adminDb, FieldValue } from "./firebaseAdmin";
import { ApiError } from "./http";
import { lerCredencial } from "./certificados";
import { carregarEmpresa, proximoNumero, type RespostaEmissao } from "./emissao";
import { cancelarNfe, emitirRps } from "@/lib/nfse/providers/paulistana";
import { SERIE_RPS, calcularRetencoes, calcularIrrf, type DadosRps } from "@/lib/nfse/providers/paulistana/xml";
import { agoraSaoPaulo, apenasDigitos } from "@/lib/nfse/util";
import { validarEntrada } from "@/lib/nfse/providers/paulistana/entrada";
import type { Ambiente, EntradaEmissao, Empresa } from "@/lib/nfse/types";

const LIMITE_PROCESSANDO_MS = 90_000;
const COD_SP = "3550308";

/** Valida a entrada (regras puras em providers/paulistana/entrada.ts) e traduz o erro para a API. */
function validarEntradaPaulistana(e: EntradaEmissao, empresa: Empresa) {
  try { return validarEntrada(e, empresa); } catch (err) { throw new ApiError(400, (err as Error).message); }
}

export async function emitirNotaPaulistana(p: { escritorioId: string; empresaId: string; uid: string; entrada: EntradaEmissao }): Promise<RespostaEmissao> {
  const db = adminDb();
  const empresa = await carregarEmpresa(p.escritorioId, p.empresaId);
  if (empresa.ativo === false) throw new ApiError(400, "Esta empresa está inativa.");
  if (empresa.certificado?.status !== "configurado") throw new ApiError(400, "Importe o certificado digital A1 da empresa antes de emitir.");
  if (empresa.certificado?.validoAte && new Date(empresa.certificado.validoAte) < new Date()) throw new ApiError(400, "O certificado digital da empresa está vencido. Importe um novo.");
  // Completa com os padrões da empresa (a importação em lote e a API não mandam estes campos).
  const c = empresa.paulistana, pj = apenasDigitos(p.entrada.tomador?.cpfCnpj).length === 14;
  const entrada: EntradaEmissao = {
    ...p.entrada,
    paulistana: {
      codigoServico: c?.codigoServico || "", aliquota: c?.aliquota ?? 0, nbs: c?.nbs || "", cClassTrib: c?.cClassTrib || "", cIndOp: c?.cIndOp || "",
      tipoRetencao: pj ? c?.retencaoPJ ?? "0" : "0", irrfPerc: pj ? c?.irrfPJ ?? 0 : 0, ...(p.entrada.paulistana || {}),
    },
  };
  const v = validarEntradaPaulistana(entrada, empresa);
  const ambiente: Ambiente = empresa.ambiente === "producao" ? "producao" : "homologacao";

  const notaId = `n_${v.chaveIdempotencia}`;
  const notaRef = db.doc(`escritorios/${p.escritorioId}/notas/${notaId}`);
  const reserva = await db.runTransaction(async (tx) => {
    const s = await tx.get(notaRef);
    const n = s.data();
    if (n?.status === "autorizada" || n?.status === "cancelada" || n?.status === "validada") return { pronta: n };
    const emAndamento = n?.status === "processando" && n.processandoDesde?.toMillis && Date.now() - n.processandoDesde.toMillis() < LIMITE_PROCESSANDO_MS;
    if (emAndamento) throw new ApiError(409, "Esta nota já está sendo processada. Aguarde alguns segundos.");
    tx.set(notaRef, {
      emissor: "paulistana", empresaId: p.empresaId, empresaCnpj: empresa.cnpj, empresaNome: empresa.razaoSocial, ambiente, status: "processando",
      processandoDesde: FieldValue.serverTimestamp(),
      tomador: { cpfCnpj: v.doc, nome: v.nome, email: v.email, ...(v.inscricaoMunicipal ? { inscricaoMunicipal: v.inscricaoMunicipal } : {}), ...(v.endereco ? { endereco: v.endereco } : {}) },
      paulistana: { codigoServico: v.codigoServico, aliquota: v.aliquota, nbs: v.nbs, cClassTrib: v.cClassTrib, cIndOp: v.cIndOp, tipoRetencao: v.tipoRetencao, irrfPerc: v.irrfPerc },
      servico: { codigoServico: v.codigoServico, descricao: `Código ${v.codigoServico} da Prefeitura` },
      discriminacao: v.disc, valor: v.valor, issRetido: v.issRetido, aliquotaIss: v.aliquota, tipoRetencaoPisCofins: v.tipoRetencao,
      irrfPerc: v.irrfPerc, retencoes: { ...calcularRetencoes(v.valor, v.tipoRetencao), irrf: calcularIrrf(v.valor, v.irrfPerc) },
      criadoPor: n?.criadoPor || p.uid, ...(n ? {} : { criadoEm: FieldValue.serverTimestamp() }),
    }, { merge: true });
    return { rps: n?.rps && n.rps.ambiente === ambiente ? n.rps : null };
  });
  if ("pronta" in reserva && reserva.pronta) {
    const n = reserva.pronta;
    return { notaId, status: n.status, resumo: "Esta nota já foi processada.", numeroNfse: n.numeroNfse ?? null };
  }
  let rps = (reserva as { rps: { numero: number; ambiente: Ambiente } | null }).rps;
  if (!rps) {
    rps = { numero: await proximoNumero(p.escritorioId, p.empresaId, ambiente, SERIE_RPS, `rps_${ambiente}`), ambiente };
    await notaRef.update({ rps });
  }

  let cred;
  try { cred = await lerCredencial(p.escritorioId, p.empresaId); }
  catch (e) {
    console.error("Erro ao ler o certificado:", e);
    await notaRef.update({ status: "erro", resumo: "Não foi possível abrir o certificado da empresa. Importe-o novamente.", atualizadoEm: FieldValue.serverTimestamp() });
    throw new ApiError(500, "Não foi possível abrir o certificado da empresa. Importe-o novamente em Empresas → Certificado.");
  }

  const dados: DadosRps = {
    inscricaoMunicipal: empresa.inscricaoMunicipal || "", serie: SERIE_RPS, numero: rps.numero, dataEmissao: agoraSaoPaulo().data,
    issRetido: v.issRetido, valor: v.valor, codigoServico: v.codigoServico, aliquota: Number((v.aliquota / 100).toFixed(4)),
    tomador: { cpfCnpj: v.doc, nome: v.nome, email: v.email, inscricaoMunicipal: v.inscricaoMunicipal, endereco: v.endereco }, discriminacao: v.disc, retencoes: calcularRetencoes(v.valor, v.tipoRetencao), irrf: calcularIrrf(v.valor, v.irrfPerc), tipoRetencao: v.tipoRetencao,
    nbs: v.nbs, cLocPrestacao: empresa.codigoMunicipio || COD_SP, cClassTrib: v.cClassTrib, cIndOp: v.cIndOp, indFinal: v.doc.length === 14 ? 0 : 1,
  };
  const r = await emitirRps({ cnpj: empresa.cnpj, rps: dados, cred, ambiente });
  const base = { xmlDps: r.pedidoXml, xmlRetorno: r.respostaXml || null, resumo: r.retorno.resumo, processandoDesde: FieldValue.delete(), atualizadoEm: FieldValue.serverTimestamp() };

  if (r.ok && r.teste) {
    await notaRef.update({ ...base, status: "validada", erros: [], resumo: "Teste validado pela Prefeitura: o pedido está correto. Nenhuma NFS-e foi gerada (ambiente de testes)." });
    return { notaId, status: "validada", resumo: "Teste validado pela Prefeitura: o pedido está correto. Nenhuma NFS-e foi gerada (ambiente de testes).", numeroNfse: null };
  }
  if (r.ok && r.retorno.chaveNfe?.numeroNfe) {
    const c = r.retorno.chaveNfe;
    await notaRef.update({
      ...base, status: "autorizada", numeroNfse: c.numeroNfe, codigoVerificacao: c.codigoVerificacao, inscricaoPrestador: c.inscricaoPrestador,
      linkPrefeitura: r.link, erros: [], emitidaEm: FieldValue.serverTimestamp(),
    });
    return { notaId, status: "autorizada", resumo: `NFS-e nº ${c.numeroNfe} emitida pela Nota Paulistana.`, numeroNfse: c.numeroNfe };
  }
  const erros = r.retorno.erros;
  const status = r.falhaDeRede || r.ok ? "erro" : "rejeitada"; // r.ok sem número de NFS-e: resposta estranha, não presume sucesso
  const resumo = r.ok ? "A Prefeitura respondeu sucesso mas não devolveu o número da NFS-e. Confira a nota no portal da Prefeitura antes de emitir de novo." : r.retorno.resumo;
  await notaRef.update({ ...base, status, erros, resumo });
  return { notaId, status, resumo, erros };
}

export async function cancelarNotaPaulistana(p: { escritorioId: string; notaId: string; uid: string; cMotivo: string; xMotivo: string }) {
  const notaRef = adminDb().doc(`escritorios/${p.escritorioId}/notas/${p.notaId}`);
  const snap = await notaRef.get();
  if (!snap.exists) throw new ApiError(404, "Nota não encontrada.");
  const nota = snap.data()!;
  if (nota.status !== "autorizada") throw new ApiError(400, "Só é possível cancelar notas autorizadas.");
  if (!nota.numeroNfse || !nota.codigoVerificacao) throw new ApiError(400, "Esta nota não tem número e código de verificação salvos; cancele pelo portal da Prefeitura.");
  const empresa = await carregarEmpresa(p.escritorioId, nota.empresaId);
  const cred = await lerCredencial(p.escritorioId, nota.empresaId).catch(() => { throw new ApiError(500, "Não foi possível abrir o certificado da empresa."); });
  const r = await cancelarNfe({
    cnpj: empresa.cnpj, inscricaoMunicipal: nota.inscricaoPrestador || empresa.inscricaoMunicipal || "", numeroNfe: String(nota.numeroNfse), codigoVerificacao: String(nota.codigoVerificacao), cred,
  });
  if (r.ok) {
    await notaRef.update({
      status: "cancelada", xmlPedidoCancelamento: r.pedidoXml, xmlEvento: r.respostaXml || null,
      cancelamento: { cMotivo: p.cMotivo, xMotivo: p.xMotivo, por: p.uid, em: FieldValue.serverTimestamp() },
      resumo: "NFS-e cancelada.", atualizadoEm: FieldValue.serverTimestamp(),
    });
    return { ok: true, resumo: "NFS-e cancelada." };
  }
  await notaRef.update({ ultimoErroCancelamento: { resumo: r.retorno.resumo, erros: r.retorno.erros, em: new Date().toISOString() }, atualizadoEm: FieldValue.serverTimestamp() });
  throw new ApiError(422, r.retorno.resumo, { erros: r.retorno.erros });
}
