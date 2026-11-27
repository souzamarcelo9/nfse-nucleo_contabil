import "server-only";
import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "./firebaseAdmin";

export class ApiError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}

export type Papel = "admin" | "operador" | "leitura";

export interface Sessao { uid: string; email: string; papel: Papel; escritorioId: string }

/** Verifica o ID token do Firebase (Authorization: Bearer ...). */
export async function usuarioDaRequisicao(req: Request): Promise<{ uid: string; email: string }> {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token) throw new ApiError(401, "Faça login para continuar.");
  try {
    const d = await adminAuth().verifyIdToken(token);
    return { uid: d.uid, email: d.email || "" };
  } catch {
    throw new ApiError(401, "Sessão expirada. Entre novamente.");
  }
}

/** Exige que o usuário seja membro ativo do escritório com um dos papéis permitidos. */
export async function exigirMembro(req: Request, escritorioId: string, papeis: Papel[] = ["admin", "operador", "leitura"]): Promise<Sessao> {
  const u = await usuarioDaRequisicao(req);
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(escritorioId)) throw new ApiError(400, "Escritório inválido.");
  const snap = await adminDb().doc(`escritorios/${escritorioId}/membros/${u.uid}`).get();
  const m = snap.data();
  if (!snap.exists || m?.ativo !== true) throw new ApiError(403, "Você não tem acesso a este escritório.");
  if (!papeis.includes(m.papel)) throw new ApiError(403, "Seu perfil não permite esta ação.");
  return { ...u, papel: m.papel as Papel, escritorioId };
}

export const idValido = (s: string) => /^[A-Za-z0-9_-]{3,64}$/.test(s);

/** Envolve um handler: converte ApiError em JSON e esconde erros internos. */
export async function responder(fn: () => Promise<Response | object>): Promise<Response> {
  try {
    const r = await fn();
    return r instanceof Response ? r : NextResponse.json(r);
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ erro: e.message, ...(e.extra || {}) }, { status: e.status });
    console.error("Erro interno:", e);
    return NextResponse.json({ erro: "Erro interno. Tente novamente em instantes." }, { status: 500 });
  }
}

export async function lerJson<T = Record<string, any>>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { throw new ApiError(400, "Corpo da requisição inválido."); }
}
