"use client";
import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query, type QueryConstraint } from "firebase/firestore";
import { db } from "@/lib/firebase/client";

/** Escuta uma coleção do Firestore em tempo real. */
export function useColecao<T = any>(caminho: string | null, ...restricoes: QueryConstraint[]) {
  const [dados, setDados] = useState<(T & { id: string })[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const chave = caminho + "|" + restricoes.length;
  useEffect(() => {
    if (!caminho) { setDados([]); setCarregando(false); return; }
    setCarregando(true);
    return onSnapshot(query(collection(db(), caminho), ...restricoes), (s) => {
      setDados(s.docs.map((d) => ({ id: d.id, ...(d.data() as T) })));
      setCarregando(false); setErro("");
    }, (e) => { setErro(e.message); setCarregando(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return { dados, carregando, erro };
}
export { orderBy, limit };

/** Como useColecao, mas refaz a consulta quando `deps` mudam (filtros, empresa, período). */
export function useColecaoQ<T = any>(caminho: string | null, deps: unknown[], montar: () => QueryConstraint[]) {
  const [dados, setDados] = useState<(T & { id: string })[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  useEffect(() => {
    if (!caminho) { setDados([]); setCarregando(false); return; }
    setCarregando(true);
    return onSnapshot(query(collection(db(), caminho), ...montar()), (s) => {
      setDados(s.docs.map((d) => ({ id: d.id, ...(d.data() as T) })));
      setCarregando(false); setErro("");
    }, (e) => { setErro(e.message); setCarregando(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caminho, ...deps]);
  return { dados, carregando, erro };
}
