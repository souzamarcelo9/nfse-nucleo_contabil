import { exigirMembro, lerJson, responder } from "@/server/http";
import { responderAjuda } from "@/server/ajuda";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Assistente de ajuda (RAG sobre a base de conhecimento do Núcleo NFS-e). Qualquer membro do escritório pode perguntar. */
export async function POST(req: Request, { params }: { params: Promise<{ eid: string }> }) {
  return responder(async () => {
    const { eid } = await params;
    const s = await exigirMembro(req, eid);
    const corpo = await lerJson(req);
    return responderAjuda(eid, s.uid, corpo);
  });
}
