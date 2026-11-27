"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { collection, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { auth, db, firebaseConfigurado } from "@/lib/firebase/client";
import type { Empresa } from "@/lib/nfse/types";

export type PapelEscritorio = "admin" | "operador" | "leitura";

interface Ctx {
  carregando: boolean;
  user: User | null;
  escritorioId: string | null;
  escritorioNome: string;
  papel: PapelEscritorio | null;
  podeEmitir: boolean;
  ehAdmin: boolean;
  empresas: Empresa[];
  empresa: Empresa | null;
  trocarEmpresa: (id: string) => void;
  semEscritorio: boolean;
  sair: () => Promise<void>;
  recarregarPerfil: () => void;
}

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authPronto, setAuthPronto] = useState(false);
  const [perfilPronto, setPerfilPronto] = useState(false);
  const [escritorioId, setEscritorioId] = useState<string | null>(null);
  const [escritorioNome, setEscritorioNome] = useState("");
  const [papel, setPapel] = useState<PapelEscritorio | null>(null);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [empresaId, setEmpresaId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!firebaseConfigurado) { setAuthPronto(true); setPerfilPronto(true); return; }
    return onAuthStateChanged(auth(), (u) => { setUser(u); setAuthPronto(true); if (!u) { setEscritorioId(null); setPapel(null); setEmpresas([]); setPerfilPronto(true); } });
  }, []);

  // Perfil do usuário → escritório atual.
  useEffect(() => {
    if (!user) return;
    setPerfilPronto(false);
    return onSnapshot(doc(db(), "usuarios", user.uid), (s) => {
      const d = s.data();
      const ids: string[] = d?.escritorioIds || [];
      setEscritorioId(d?.escritorioAtual && ids.includes(d.escritorioAtual) ? d.escritorioAtual : ids[0] || null);
      setPerfilPronto(true);
    }, () => setPerfilPronto(true));
  }, [user, tick]);

  // Dados do escritório, papel e empresas.
  useEffect(() => {
    if (!user || !escritorioId) { setPapel(null); setEmpresas([]); return; }
    const u1 = onSnapshot(doc(db(), "escritorios", escritorioId), (s) => setEscritorioNome(s.data()?.nome || ""));
    const u2 = onSnapshot(doc(db(), `escritorios/${escritorioId}/membros`, user.uid), (s) => setPapel(s.exists() && s.data()?.ativo ? (s.data()!.papel as PapelEscritorio) : null));
    const u3 = onSnapshot(collection(db(), `escritorios/${escritorioId}/empresas`), (s) => {
      const lista = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Empresa, "id">) }));
      lista.sort((a, b) => a.razaoSocial.localeCompare(b.razaoSocial, "pt-BR"));
      setEmpresas(lista);
    });
    return () => { u1(); u2(); u3(); };
  }, [user, escritorioId]);

  // Empresa atual lembrada neste navegador.
  useEffect(() => {
    if (!escritorioId) return;
    try { setEmpresaId(localStorage.getItem(`nfse:empresa:${escritorioId}`)); } catch { /* sem storage */ }
  }, [escritorioId]);

  const empresa = useMemo(() => empresas.find((e) => e.id === empresaId) || empresas.find((e) => e.ativo !== false) || empresas[0] || null, [empresas, empresaId]);

  const trocarEmpresa = useCallback((id: string) => {
    setEmpresaId(id);
    try { if (escritorioId) localStorage.setItem(`nfse:empresa:${escritorioId}`, id); } catch { /* sem storage */ }
  }, [escritorioId]);

  const valor: Ctx = {
    carregando: !authPronto || (!!user && !perfilPronto),
    user, escritorioId, escritorioNome, papel,
    podeEmitir: papel === "admin" || papel === "operador",
    ehAdmin: papel === "admin",
    empresas, empresa, trocarEmpresa,
    semEscritorio: !!user && perfilPronto && !escritorioId,
    sair: async () => { await signOut(auth()); },
    recarregarPerfil: () => setTick((t) => t + 1),
  };
  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useApp fora do AuthProvider");
  return c;
}

/** Troca o escritório atual (para quem pertence a mais de um). */
export async function selecionarEscritorio(uid: string, escritorioId: string) {
  await updateDoc(doc(db(), "usuarios", uid), { escritorioAtual: escritorioId });
}
