import { adminDb, FieldValue } from "@/server/firebaseAdmin";
import { ApiError, exigirMembro, lerJson, responder } from "@/server/http";
import { normalizarEmpresa } from "@/server/empresas";

export const runtime = "nodejs";

/** Cadastra uma empresa emissora no escritório. */
export async function POST(req: Request, { params }: { params: Promise<{ eid: string }> }) {
  return responder(async () => {
    const { eid } = await params;
    const s = await exigirMembro(req, eid, ["admin"]);
    const dados = normalizarEmpresa(await lerJson(req));
    const db = adminDb();
    const existente = await db.collection(`escritorios/${eid}/empresas`).where("cnpj", "==", dados.cnpj).limit(1).get();
    if (!existente.empty) throw new ApiError(409, "Já existe uma empresa com este CNPJ no escritório.");
    const total = (await db.collection(`escritorios/${eid}/empresas`).count().get()).data().count;
    if (total >= 200) throw new ApiError(400, "Limite de empresas do escritório atingido.");
    const ref = db.collection(`escritorios/${eid}/empresas`).doc();
    await ref.set({ ...dados, ativo: true, certificado: { status: "ausente" }, servicosFavoritos: dados.servicosFavoritos || [], criadoPor: s.uid, criadoEm: FieldValue.serverTimestamp(), atualizadoEm: FieldValue.serverTimestamp() });
    return { empresaId: ref.id };
  });
}
