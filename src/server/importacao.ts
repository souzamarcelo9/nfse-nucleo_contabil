import "server-only";
import { adminDb, FieldValue } from "./firebaseAdmin";
import { lerNfse } from "@/lib/nfse/xml/ler-nfse";
import { apenasDigitos } from "@/lib/nfse/util";
import { conferirVinculo } from "@/lib/nfse/vinculo";
import { ApiError } from "./http";
import type { Empresa } from "@/lib/nfse/types";

export interface ResultadoImportacao { arquivo: string; status: "importada" | "duplicada" | "erro"; mensagem: string; numero?: string }

/** Importa XMLs de NFS-e (emitidas por outros emissores) para o histórico do escritório.
 * Só aceita notas cujo prestador seja uma empresa cadastrada; deduplica pela chave de acesso. */
export async function importarXmls(p: { escritorioId: string; uid: string; arquivos: { nome: string; xml: string }[] }): Promise<ResultadoImportacao[]> {
  const db = adminDb();
  const empSnap = await db.collection(`escritorios/${p.escritorioId}/empresas`).get();
  const porCnpj = new Map<string, Empresa>();
  empSnap.docs.forEach((d) => { const e = { id: d.id, ...(d.data() as Omit<Empresa, "id">) }; porCnpj.set(apenasDigitos(e.cnpj), e); });
  const out: ResultadoImportacao[] = [];
  for (const a of p.arquivos) {
    try {
      if (!a.xml || a.xml.length > 400_000) throw new Error("Arquivo vazio ou grande demais (máx. 400 KB).");
      if (/<!DOCTYPE|<!ENTITY/i.test(a.xml)) throw new Error("XML com declaração DOCTYPE/ENTITY não é aceito.");
      const r = lerNfse(a.xml);
      const emp = porCnpj.get(apenasDigitos(r.prestador.cnpj));
      if (!emp) throw new Error(`O prestador (CNPJ ${r.prestador.cnpj}) não está cadastrado em Empresas.`);
      const ja = await db.collection(`escritorios/${p.escritorioId}/notas`).where("chaveAcesso", "==", r.chave).limit(1).get();
      if (!ja.empty) { out.push({ arquivo: a.nome, status: "duplicada", mensagem: "Já existe no histórico.", numero: r.numero }); continue; }
      const emissao = new Date(r.emissao);
      await db.doc(`escritorios/${p.escritorioId}/notas/i_${r.chave}`).set({
        origem: "importada", empresaId: emp.id, empresaCnpj: emp.cnpj, empresaNome: emp.razaoSocial, ambiente: r.ambiente, status: "autorizada",
        tomador: { cpfCnpj: apenasDigitos(r.tomador.doc), nome: r.tomador.nome, email: r.tomador.email, fone: apenasDigitos(r.tomador.fone) },
        servico: { cTribNac: r.servico.cTribNac, cTribMun: r.servico.cTribMun, descricao: r.servico.nome || r.servico.descricao.slice(0, 120) },
        discriminacao: r.servico.descricao, valor: r.valorServico, issRetido: r.iss.retido, competencia: r.competencia || null,
        numeroNfse: r.numero, chaveAcesso: r.chave, xmlNfse: a.xml, resumo: `NFS-e nº ${r.numero} importada.`,
        criadoEm: isNaN(emissao.getTime()) ? FieldValue.serverTimestamp() : emissao, importadaEm: FieldValue.serverTimestamp(), importadaPor: p.uid, atualizadoEm: FieldValue.serverTimestamp(),
      });
      out.push({ arquivo: a.nome, status: "importada", mensagem: `NFS-e nº ${r.numero} importada em ${emp.razaoSocial}.`, numero: r.numero });
    } catch (e) { out.push({ arquivo: a.nome, status: "erro", mensagem: (e as Error).message }); }
  }
  return out;
}

/** Vincula o XML de uma NFS-e emitida no portal do governo a uma nota rejeitada do painel (mesma empresa, tomador e valor). */
export async function vincularXmlANota(p: { escritorioId: string; notaId: string; uid: string; xml: string }) {
  const db = adminDb();
  if (!p.xml || p.xml.length > 400_000) throw new ApiError(400, "Arquivo vazio ou grande demais (máx. 400 KB).");
  if (/<!DOCTYPE|<!ENTITY/i.test(p.xml)) throw new ApiError(400, "XML com declaração DOCTYPE/ENTITY não é aceito.");
  const ref = db.doc(`escritorios/${p.escritorioId}/notas/${p.notaId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new ApiError(404, "Nota não encontrada.");
  const nota = snap.data()!;
  let r;
  try { r = lerNfse(p.xml); } catch (e) { throw new ApiError(400, `Não foi possível ler o XML: ${(e as Error).message}`); }
  const erro = conferirVinculo(nota as any, r);
  if (erro) throw new ApiError(400, erro);
  const ja = await db.collection(`escritorios/${p.escritorioId}/notas`).where("chaveAcesso", "==", r.chave).limit(1).get();
  if (!ja.empty) throw new ApiError(409, `Esta NFS-e (nº ${r.numero}) já está no histórico (provavelmente importada). A nota importada já está autorizada e tem o PDF; esta nota rejeitada não precisa ser vinculada.`);
  await ref.update({
    status: "autorizada", chaveAcesso: r.chave, numeroNfse: r.numero, xmlNfse: p.xml, erros: [], alertas: [],
    resumo: `NFS-e nº ${r.numero} emitida no portal do governo e vinculada a esta nota.`,
    origem: "vinculada", vinculadaEm: FieldValue.serverTimestamp(), vinculadaPor: p.uid, processandoDesde: FieldValue.delete(), atualizadoEm: FieldValue.serverTimestamp(),
  });
  return { numero: r.numero, resumo: `NFS-e nº ${r.numero} vinculada.` };
}
