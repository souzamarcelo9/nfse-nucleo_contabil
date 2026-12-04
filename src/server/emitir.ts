import "server-only";
import { adminDb } from "./firebaseAdmin";
import { ApiError } from "./http";
import { cancelarNota, carregarEmpresa, emitirNota } from "./emissao";
import { cancelarNotaPaulistana, emitirNotaPaulistana } from "./emissao-paulistana";
import type { EntradaEmissao } from "@/lib/nfse/types";

/** Escolhe o emissor da empresa (Nacional ou Nota Paulistana) — o resto do sistema não precisa saber qual. */
export async function emitir(p: { escritorioId: string; empresaId: string; uid: string; entrada: EntradaEmissao }) {
  const empresa = await carregarEmpresa(p.escritorioId, p.empresaId);
  return empresa.emissor === "paulistana" ? emitirNotaPaulistana(p) : emitirNota(p);
}

export async function cancelar(p: { escritorioId: string; notaId: string; uid: string; cMotivo: string; xMotivo: string }) {
  const snap = await adminDb().doc(`escritorios/${p.escritorioId}/notas/${p.notaId}`).get();
  if (!snap.exists) throw new ApiError(404, "Nota não encontrada.");
  return snap.data()!.emissor === "paulistana" ? cancelarNotaPaulistana(p) : cancelarNota(p);
}
