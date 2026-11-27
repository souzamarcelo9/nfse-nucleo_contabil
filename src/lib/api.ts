"use client";
import { auth } from "./firebase/client";

export class ErroApi extends Error {
  constructor(public status: number, message: string, public dados?: any) { super(message); }
}

/** Chama as rotas do servidor com o ID token do usuário. */
export async function api<T = any>(caminho: string, init: { metodo?: string; corpo?: unknown; blob?: boolean } = {}): Promise<T> {
  const u = auth().currentUser;
  if (!u) throw new ErroApi(401, "Sessão expirada. Entre novamente.");
  const token = await u.getIdToken();
  const r = await fetch(caminho, {
    method: init.metodo || (init.corpo !== undefined ? "POST" : "GET"),
    headers: { Authorization: `Bearer ${token}`, ...(init.corpo !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: init.corpo !== undefined ? JSON.stringify(init.corpo) : undefined,
  });
  if (!r.ok) {
    let dados: any = null;
    try { dados = await r.json(); } catch { /* sem corpo */ }
    throw new ErroApi(r.status, dados?.erro || `Falha na requisição (HTTP ${r.status}).`, dados);
  }
  return (init.blob ? await r.blob() : await r.json()) as T;
}

/** Baixa um arquivo servido por uma rota autenticada. */
export async function baixarArquivo(caminho: string, nomePadrao: string) {
  const blob = await api<Blob>(caminho, { blob: true });
  salvarBlob(blob, nomePadrao);
}

export function salvarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
