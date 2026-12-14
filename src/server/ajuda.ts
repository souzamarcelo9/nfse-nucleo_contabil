import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebaseAdmin";
import { ApiError, idValido } from "./http";
import { gerarResposta, type ChamarModelo, type Mensagem, type RespostaAjuda } from "@/lib/ajuda/assistente";
import { extrairCodigosErro } from "@/lib/ajuda/busca";
import { chamadorAnthropic } from "@/lib/ajuda/anthropic";

const LIMITE_DIARIO = Number(process.env.AJUDA_LIMITE_DIARIO) || 40;

const cortar = (s: unknown, n: number) => String(s ?? "").slice(0, n);

/** Contexto que o assistente enxerga: só dados não sensíveis da empresa e da nota que a pessoa está vendo. */
async function carregarContexto(eid: string, ctx: { notaId?: string; empresaId?: string; pagina?: string }) {
  const linhas: string[] = []; const codigos: string[] = [];
  if (ctx.pagina) linhas.push(`Tela atual: ${cortar(ctx.pagina, 80)}`);
  let empresaId = ctx.empresaId && idValido(ctx.empresaId) ? ctx.empresaId : "";
  if (ctx.notaId && idValido(ctx.notaId)) {
    const s = await adminDb().doc(`escritorios/${eid}/notas/${ctx.notaId}`).get();
    if (s.exists) {
      const n = s.data()!; empresaId = n.empresaId || empresaId;
      linhas.push(`Nota aberta: nº ${n.numeroNfse || "(sem número)"}, status ${n.status}, emissor ${n.emissor || "nacional"}, valor R$ ${n.valor}, ambiente ${n.ambiente}.`);
      for (const e of (Array.isArray(n.erros) ? n.erros : []).slice(0, 5)) {
        if (e?.codigo) codigos.push(String(e.codigo));
        linhas.push(`Erro da nota: ${cortar(e?.codigo, 12)} ${cortar(e?.descricao, 300)} ${cortar(e?.complemento, 200)}`.trim());
      }
      if (n.resumo && !n.erros?.length) linhas.push(`Resumo: ${cortar(n.resumo, 300)}`);
    }
  }
  if (empresaId && idValido(empresaId)) {
    const s = await adminDb().doc(`escritorios/${eid}/empresas/${empresaId}`).get();
    if (s.exists) {
      const e = s.data()!;
      linhas.push(`Empresa: ${cortar(e.razaoSocial, 80)}; regime ${e.regime}; emissor ${e.emissor || "nacional"}; município IBGE ${e.codigoMunicipio}; ambiente ${e.ambiente}; IBS/CBS ${e.ibscbs?.ativo ? "ligado" : "desligado"}; IRRF padrão ${e.irrfPJ ?? 0}%; alíquota ISS cadastrada ${e.aliquotaIss ?? "em branco"}.`);
    }
  }
  return { texto: linhas.join("\n"), codigos };
}

/** Limite diário por usuário (controle de custo). */
async function contarUso(eid: string, uid: string) {
  const dia = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const ref = adminDb().doc(`escritorios/${eid}/ajudaUso/${uid}_${dia}`);
  await adminDb().runTransaction(async (tx) => {
    const n = (await tx.get(ref)).data()?.n || 0;
    if (n >= LIMITE_DIARIO) throw new ApiError(429, `Você atingiu o limite de ${LIMITE_DIARIO} perguntas por dia ao assistente. Tente amanhã ou acione o time de suporte.`);
    tx.set(ref, { n: n + 1, uid, dia, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
  });
}

export async function responderAjuda(eid: string, uid: string, corpo: { pergunta?: string; historico?: Mensagem[]; contexto?: { notaId?: string; empresaId?: string; pagina?: string } }): Promise<RespostaAjuda> {
  const pergunta = cortar(corpo.pergunta, 1000).trim();
  if (!pergunta) throw new ApiError(400, "Escreva a sua dúvida.");
  await contarUso(eid, uid);
  const ctx = await carregarContexto(eid, corpo.contexto || {}).catch(() => ({ texto: "", codigos: [] as string[] }));
  const chave = process.env.ANTHROPIC_API_KEY;
  const r = await gerarResposta(
    { pergunta, historico: Array.isArray(corpo.historico) ? corpo.historico : [], contexto: ctx.texto, codigos: ctx.codigos, contatoSuporte: process.env.NEXT_PUBLIC_SUPORTE_CONTATO || undefined },
    chave ? chamadorAnthropic(chave) : null,
  );
  // Registro para melhorar a base: o que perguntaram e o que não achou resposta (sem dados de nota além do que a pessoa digitou).
  adminDb().collection(`escritorios/${eid}/ajudaLog`).add({
    uid, em: FieldValue.serverTimestamp(), pergunta: pergunta.slice(0, 500), codigos: extrairCodigosErro(pergunta),
    artigos: r.fontes.map((f) => f.id), escalar: r.escalar, modo: r.modo, pagina: cortar(corpo.contexto?.pagina, 80),
  }).catch(() => {});
  return r;
}
