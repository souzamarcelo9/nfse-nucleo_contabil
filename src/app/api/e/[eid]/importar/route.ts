import { ApiError, exigirMembro, lerJson, responder } from "@/server/http";
import { importarXmls } from "@/server/importacao";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ eid: string }> }) {
  return responder(async () => {
    const { eid } = await params;
    const s = await exigirMembro(req, eid, ["admin", "operador"]);
    const { arquivos } = await lerJson<{ arquivos?: { nome?: string; xml?: string }[] }>(req);
    if (!Array.isArray(arquivos) || !arquivos.length) throw new ApiError(400, "Envie ao menos um XML.");
    if (arquivos.length > 25) throw new ApiError(400, "Envie no máximo 25 arquivos por vez.");
    const resultados = await importarXmls({ escritorioId: eid, uid: s.uid, arquivos: arquivos.map((a) => ({ nome: String(a.nome || "arquivo.xml").slice(0, 120), xml: String(a.xml || "") })) });
    return { resultados };
  });
}
