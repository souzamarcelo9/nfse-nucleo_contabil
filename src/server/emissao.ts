import "server-only";
import { adminDb, FieldValue } from "./firebaseAdmin";
import { ApiError } from "./http";
import { lerCredencial } from "./certificados";
import { provedorDoMunicipio } from "@/lib/nfse/providers";
import { extrairDadosNfse } from "@/lib/nfse/providers/nacional";
import { consultarPorIdDps } from "@/lib/nfse/providers/nacional/sefin";
import { nfseConfereComEntrada } from "@/lib/nfse/xml/confere";
import { normalizarErros } from "@/lib/nfse/providers/nacional/erros";
import { idContador, serieDaEmpresa } from "@/lib/nfse/numeracao";
import { montarIdDps } from "@/lib/nfse/layouts/dps-1.01";
import { faltasEnderecoNacional, normalizarEndereco, normalizarInscricaoMunicipal } from "@/lib/nfse/tomador";
import { municipioPorIbge } from "@/lib/nfse/municipios";
import { servicoPorCodigo, restricaoServico } from "@/lib/nfse/servicos";
import { eventoObrigatorio, eventoPermitido, normalizarEvento } from "@/lib/nfse/evento";
import { apenasDigitos, textoLivre, validarCpfCnpj } from "@/lib/nfse/util";
import { exigeImovel, normalizarImovel } from "@/lib/nfse/imovel";
import { calcularIrrf } from "@/lib/nfse/providers/paulistana/retencao";
import type { Ambiente, EntradaEmissao, Empresa } from "@/lib/nfse/types";

const LIMITE_PROCESSANDO_MS = 90_000;

export async function carregarEmpresa(escritorioId: string, empresaId: string): Promise<Empresa> {
  const snap = await adminDb().doc(`escritorios/${escritorioId}/empresas/${empresaId}`).get();
  if (!snap.exists) throw new ApiError(404, "Empresa não encontrada.");
  return { id: snap.id, ...(snap.data() as Omit<Empresa, "id">) };
}

function validarEntrada(e: EntradaEmissao): EntradaEmissao {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(e.chaveIdempotencia || "")) throw new ApiError(400, "Identificador da emissão inválido. Recarregue a página.");
  const doc = apenasDigitos(e.tomador?.cpfCnpj);
  if (doc && !validarCpfCnpj(doc)) throw new ApiError(400, "CPF/CNPJ do tomador inválido.");
  if (doc && !textoLivre(e.tomador?.nome, 150)) throw new ApiError(400, "Informe o nome/razão social do tomador.");
  const valor = Number(e.valor);
  if (!(valor > 0) || valor > 1e9) throw new ApiError(400, "Valor do serviço inválido.");
  const serv = servicoPorCodigo(apenasDigitos(e.cTribNac));
  if (!serv) throw new ApiError(400, "Serviço não encontrado na lista nacional.");
  const rest = restricaoServico(serv);
  if (rest) throw new ApiError(400, rest);
  const disc = textoLivre(e.discriminacao, 1000);
  if (!disc) throw new ApiError(400, "Descreva o serviço prestado (discriminação).");
  const mun = apenasDigitos(e.cTribMun);
  if (mun && mun.length !== 3) throw new ApiError(400, "O código complementar municipal tem 3 dígitos.");
  const dCompet = e.dCompet && /^\d{4}-\d{2}-\d{2}$/.test(e.dCompet) ? e.dCompet : undefined;
  let endereco, inscricaoMunicipal;
  try { endereco = normalizarEndereco(e.tomador?.endereco); inscricaoMunicipal = normalizarInscricaoMunicipal(e.tomador?.inscricaoMunicipal); } catch (err) { throw new ApiError(400, (err as Error).message); }
  let atvEvento;
  if (eventoObrigatorio(serv) || (eventoPermitido(serv) && e.atvEvento)) {
    try { atvEvento = normalizarEvento(e.atvEvento); } catch (err) { throw new ApiError(400, (err as Error).message); }
  }
  let imovel;
  try { imovel = normalizarImovel(e.imovel); } catch (err) { throw new ApiError(400, (err as Error).message); }
  const faltas = faltasEnderecoNacional(endereco);
  if (faltas.length) throw new ApiError(400, `Endereço do tomador incompleto: informe ${faltas.join(", ")} (ou deixe o endereço em branco).`);
  const irrfBruto = e.irrfPerc == null || (e.irrfPerc as unknown) === "" ? undefined : Number(String(e.irrfPerc).replace(",", "."));
  if (irrfBruto !== undefined && (!Number.isFinite(irrfBruto) || irrfBruto < 0 || irrfBruto > 15)) throw new ApiError(400, "O percentual de IRRF deve estar entre 0 e 15%.");
  if (irrfBruto && doc.length !== 14) throw new ApiError(400, "Retenção de IRRF só se aplica a tomador pessoa jurídica (CNPJ).");
  return {
    chaveIdempotencia: e.chaveIdempotencia,
    ...(imovel ? { imovel } : {}),
    ...(e.semIbsCbs === true ? { semIbsCbs: true } : {}),
    ...(irrfBruto !== undefined ? { irrfPerc: Math.round(irrfBruto * 100) / 100 } : {}),
    tomador: { cpfCnpj: doc, nome: textoLivre(e.tomador?.nome, 150), email: String(e.tomador?.email || "").trim().slice(0, 80), fone: apenasDigitos(e.tomador?.fone), ...(inscricaoMunicipal ? { inscricaoMunicipal } : {}), ...(endereco ? { endereco } : {}) },
    cTribNac: serv.c, cTribMun: mun, discriminacao: disc, valor: Math.round(valor * 100) / 100, issRetido: e.issRetido === true, dCompet, ...(atvEvento ? { atvEvento } : {}),
  };
}

/** Próximo nDPS da empresa — contador transacional, separado por ambiente
 * (os números de teste não consomem a sequência de produção). */
export async function proximoNumero(escritorioId: string, empresaId: string, ambiente: Ambiente, serie: string, contadorId?: string): Promise<number> {
  const db = adminDb();
  const ref = db.doc(`escritorios/${escritorioId}/empresas/${empresaId}/contadores/${contadorId ?? idContador(ambiente, serie)}`);
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const prox = (s.exists ? Number(s.data()!.ultimo) || 0 : 0) + 1;
    tx.set(ref, { ultimo: prox, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
    return prox;
  });
}

export interface RespostaEmissao { notaId: string; status: string; resumo: string; chaveAcesso?: string; numeroNfse?: string | null; erros?: unknown[] }

export async function emitirNota(p: { escritorioId: string; empresaId: string; uid: string; entrada: EntradaEmissao }): Promise<RespostaEmissao> {
  const db = adminDb();
  const empresa = await carregarEmpresa(p.escritorioId, p.empresaId);
  if (empresa.ativo === false) throw new ApiError(400, "Esta empresa está inativa.");
  if (empresa.certificado?.status !== "configurado") throw new ApiError(400, "Importe o certificado digital A1 da empresa antes de emitir.");
  municipioPorIbge(empresa.codigoMunicipio);
  const entrada = validarEntrada(p.entrada);
  // IRRF: sem valor informado (API/importação), vale o padrão da empresa para tomador PJ. Só Lucro Presumido/Real.
  const pj = apenasDigitos(entrada.tomador.cpfCnpj).length === 14;
  if (exigeImovel(empresa.ibscbs, entrada.semIbsCbs) && !entrada.imovel) throw new ApiError(400, "Informe o imóvel da operação (CIB ou endereço): a Sefin exige o grupo do imóvel para este indicador de operação (E0932).");
  entrada.irrfPerc = pj ? entrada.irrfPerc ?? empresa.irrfPJ ?? 0 : 0;
  if (entrada.irrfPerc > 0 && empresa.regime !== "nao_optante") throw new ApiError(400, "A retenção de IRRF só é informada por empresas do Lucro Presumido/Real (não optantes do Simples).");
  entrada.irrfValor = entrada.irrfPerc > 0 ? calcularIrrf(entrada.valor, entrada.irrfPerc) : 0;
  const ambiente: Ambiente = empresa.ambiente === "producao" ? "producao" : "homologacao";
  if (empresa.certificado?.validoAte && new Date(empresa.certificado.validoAte) < new Date()) throw new ApiError(400, "O certificado digital da empresa está vencido. Importe um novo.");

  const notaId = `n_${entrada.chaveIdempotencia}`;
  const notaRef = db.doc(`escritorios/${p.escritorioId}/notas/${notaId}`);
  const serie = serieDaEmpresa(empresa);

  // Reserva a nota (idempotência) e o número da DPS na mesma transação lógica.
  const reserva = await db.runTransaction(async (tx) => {
    const s = await tx.get(notaRef);
    const n = s.data();
    if (n?.status === "autorizada" || n?.status === "cancelada") return { pronta: n };
    const agora = Date.now();
    const emAndamento = n?.status === "processando" && n.processandoDesde?.toMillis && agora - n.processandoDesde.toMillis() < LIMITE_PROCESSANDO_MS;
    if (emAndamento) throw new ApiError(409, "Esta nota já está sendo processada. Aguarde alguns segundos.");
    const reaproveitada = !!(n?.dps && n.dps.ambiente === ambiente && Number(n.dps.serie) === Number(serie));
    tx.set(notaRef, {
      empresaId: p.empresaId, empresaCnpj: empresa.cnpj, empresaNome: empresa.razaoSocial, ambiente, status: "processando",
      processandoDesde: FieldValue.serverTimestamp(),
      tomador: entrada.tomador, servico: { cTribNac: entrada.cTribNac, cTribMun: entrada.cTribMun || "", descricao: servicoPorCodigo(entrada.cTribNac)?.d || "" },
      discriminacao: entrada.discriminacao, valor: entrada.valor, issRetido: entrada.issRetido, irrfPerc: entrada.irrfPerc ?? 0, irrfValor: entrada.irrfValor ?? 0, imovel: entrada.imovel ?? null, semIbsCbs: entrada.semIbsCbs === true, atvEvento: entrada.atvEvento ?? null,
      competencia: entrada.dCompet || null, criadoPor: n?.criadoPor || p.uid, ...(n ? {} : { criadoEm: FieldValue.serverTimestamp() }),
    }, { merge: true });
    return { reaproveitada, dpsExistente: reaproveitada ? n!.dps : null };
  });
  if ("pronta" in reserva && reserva.pronta) {
    return { notaId, status: reserva.pronta.status, resumo: "Esta nota já foi emitida.", chaveAcesso: reserva.pronta.chaveAcesso, numeroNfse: reserva.pronta.numeroNfse };
  }

  let reaproveitada = (reserva as { reaproveitada: boolean }).reaproveitada;
  let dps = (reserva as { dpsExistente: { nDPS: number; serie: string; ambiente: Ambiente } | null }).dpsExistente;
  if (!dps) {
    dps = { nDPS: await proximoNumero(p.escritorioId, p.empresaId, ambiente, serie), serie, ambiente };
    await notaRef.update({ dps });
  }

  let cred;
  try { cred = await lerCredencial(p.escritorioId, p.empresaId); }
  catch (e) {
    console.error("Erro ao ler o certificado:", e);
    await notaRef.update({ status: "erro", resumo: "Não foi possível abrir o certificado da empresa. Importe-o novamente.", atualizadoEm: FieldValue.serverTimestamp() });
    throw new ApiError(500, "Não foi possível abrir o certificado da empresa. Importe-o novamente em Empresas → Certificado.");
  }

  const provedor = provedorDoMunicipio(empresa.codigoMunicipio);
  let r = await provedor.emitir({ empresa, cred, entrada, ambiente, numero: { nDPS: dps.nDPS, serie: dps.serie, reaproveitada } });
  let idDps = montarIdDps({ cLocEmi: empresa.codigoMunicipio, cnpj: empresa.cnpj, serie: dps.serie, nDPS: dps.nDPS });

  // E0014 = série+número já usados por OUTRA NFS-e (outro sistema, portal do governo…). Antes de pular o número,
  // confere se a nota existente não é a nossa (resposta perdida): se for, adota; se não for, usa o próximo número.
  for (let tentativa = 0; tentativa < 8 && !r.ok && normalizarErros(r.erros).some((e) => e.codigo === "E0014"); tentativa++) {
    const ja = await consultarPorIdDps({ ambiente, idDps, cred }).catch(() => null);
    if (!ja) break; // não dá para saber se a nota é nossa: não arrisca duplicar
    if (ja.encontrada && ja.nfseXml && nfseConfereComEntrada(ja.nfseXml, entrada)) {
      r = { ok: true, chaveAcesso: ja.chaveAcesso, idDps, nfseXml: ja.nfseXml, dpsXml: "", erros: [], resumo: "NFS-e recuperada na Sefin (DPS já processada).", alertas: [] } as typeof r;
      break;
    }
    dps = { nDPS: await proximoNumero(p.escritorioId, p.empresaId, ambiente, dps.serie), serie: dps.serie, ambiente };
    await notaRef.update({ dps });
    reaproveitada = false;
    idDps = montarIdDps({ cLocEmi: empresa.codigoMunicipio, cnpj: empresa.cnpj, serie: dps.serie, nDPS: dps.nDPS });
    r = await provedor.emitir({ empresa, cred, entrada, ambiente, numero: { nDPS: dps.nDPS, serie: dps.serie, reaproveitada: false } });
  }

  if (r.ok && r.nfseXml && r.chaveAcesso) {
    const info = extrairDadosNfse(r.nfseXml);
    await notaRef.update({
      status: "autorizada", chaveAcesso: r.chaveAcesso, idDps, numeroNfse: info.nNFSe, dataProcessamento: info.dhProc,
      xmlDps: r.dpsXml || null, xmlNfse: r.nfseXml, alertas: r.alertas || [], erros: [], resumo: `NFS-e nº ${info.nNFSe || "—"} emitida.`,
      processandoDesde: FieldValue.delete(), emitidaEm: FieldValue.serverTimestamp(), atualizadoEm: FieldValue.serverTimestamp(),
    });
    // Aprende o que funcionou para esta empresa (IM e algoritmo de assinatura).
    if (r.algoritmoUsado && (empresa.nfseAssinatura !== r.algoritmoUsado || (empresa.nfseEnviaIM === true) !== (r.enviouIM === true))) {
      await db.doc(`escritorios/${p.escritorioId}/empresas/${p.empresaId}`).update({ nfseAssinatura: r.algoritmoUsado, nfseEnviaIM: r.enviouIM === true }).catch(() => {});
    }
    // Memoriza o código complementar que a Sefin aceitou para este serviço (vira o padrão da próxima emissão).
    const usado = entrada.cTribMun || "";
    if (empresa.cTribMunUsado?.[`s${entrada.cTribNac}`] !== usado) {
      await db.doc(`escritorios/${p.escritorioId}/empresas/${p.empresaId}`).update({ [`cTribMunUsado.s${entrada.cTribNac}`]: usado }).catch(() => {});
    }
    // Memoriza o esquema do DPS que a Sefin aceitou neste ambiente.
    const eq = r.esquemaUsado, antEq = empresa.nfseEsquema?.[ambiente];
    if (eq && (eq.finNFSe !== antEq?.finNFSe || eq.indDest !== antEq?.indDest)) {
      await db.doc(`escritorios/${p.escritorioId}/empresas/${p.empresaId}`).update({ [`nfseEsquema.${ambiente}`]: eq }).catch(() => {});
    }
    return { notaId, status: "autorizada", resumo: `NFS-e nº ${info.nNFSe || "—"} emitida.`, chaveAcesso: r.chaveAcesso, numeroNfse: info.nNFSe };
  }

  const status = r.falhaDeRede ? "erro" : "rejeitada";
  const erros = normalizarErros(r.erros);
  await notaRef.update({
    status, idDps, xmlDps: r.dpsXml || null, erros, resumo: r.resumo, retornoBruto: r.bruto || "", http: r.http || null,
    processandoDesde: FieldValue.delete(), atualizadoEm: FieldValue.serverTimestamp(),
  });
  return { notaId, status, resumo: r.resumo, erros };
}

export async function cancelarNota(p: { escritorioId: string; notaId: string; uid: string; cMotivo: string; xMotivo: string }) {
  const db = adminDb();
  const notaRef = db.doc(`escritorios/${p.escritorioId}/notas/${p.notaId}`);
  const snap = await notaRef.get();
  if (!snap.exists) throw new ApiError(404, "Nota não encontrada.");
  const nota = snap.data()!;
  if (nota.status !== "autorizada") throw new ApiError(400, "Só é possível cancelar notas autorizadas.");
  const empresa = await carregarEmpresa(p.escritorioId, nota.empresaId);
  const cred = await lerCredencial(p.escritorioId, nota.empresaId).catch(() => { throw new ApiError(500, "Não foi possível abrir o certificado da empresa."); });
  const ambiente: Ambiente = nota.ambiente === "producao" ? "producao" : "homologacao";
  const r = await provedorDoMunicipio(empresa.codigoMunicipio).cancelar({ empresa, cred, ambiente, chaveAcesso: nota.chaveAcesso, cMotivo: p.cMotivo, xMotivo: p.xMotivo });
  if (r.ok) {
    await notaRef.update({
      status: "cancelada", xmlEvento: r.eventoXml || null, xmlPedidoCancelamento: r.pedidoXml,
      cancelamento: { cMotivo: p.cMotivo, xMotivo: p.xMotivo, por: p.uid, em: FieldValue.serverTimestamp() },
      resumo: "NFS-e cancelada.", atualizadoEm: FieldValue.serverTimestamp(),
    });
    return { ok: true, resumo: "NFS-e cancelada." };
  }
  await notaRef.update({ ultimoErroCancelamento: { resumo: r.resumo, erros: normalizarErros(r.erros), em: new Date().toISOString() }, atualizadoEm: FieldValue.serverTimestamp() });
  throw new ApiError(422, r.resumo, { erros: normalizarErros(r.erros) });
}
