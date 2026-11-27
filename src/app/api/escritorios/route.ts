import { adminDb, FieldValue } from "@/server/firebaseAdmin";
import { ApiError, lerJson, responder, usuarioDaRequisicao } from "@/server/http";
import { textoLivre } from "@/lib/nfse/util";

export const runtime = "nodejs";

/** Cria o escritório (conta) do usuário no primeiro acesso e o torna administrador. */
export async function POST(req: Request) {
  return responder(async () => {
    const u = await usuarioDaRequisicao(req);
    const { nome } = await lerJson<{ nome?: string }>(req);
    const nomeEscritorio = textoLivre(nome, 120);
    if (nomeEscritorio.length < 2) throw new ApiError(400, "Informe o nome do escritório ou da empresa.");
    const db = adminDb();
    const perfilRef = db.doc(`usuarios/${u.uid}`);
    const perfil = await perfilRef.get();
    if (perfil.exists && (perfil.data()?.escritorioIds || []).length >= 3) throw new ApiError(400, "Limite de escritórios por usuário atingido.");
    const ref = db.collection("escritorios").doc();
    const batch = db.batch();
    batch.set(ref, { nome: nomeEscritorio, criadoPor: u.uid, criadoEm: FieldValue.serverTimestamp() });
    batch.set(ref.collection("membros").doc(u.uid), { uid: u.uid, email: u.email, papel: "admin", ativo: true, criadoEm: FieldValue.serverTimestamp() });
    batch.set(perfilRef, { email: u.email, escritorioIds: FieldValue.arrayUnion(ref.id), escritorioAtual: ref.id }, { merge: true });
    await batch.commit();
    return { escritorioId: ref.id };
  });
}
