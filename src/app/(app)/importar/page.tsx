"use client";
import { useRef, useState } from "react";
import JSZip from "jszip";
import { Upload } from "lucide-react";
import { useApp } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Alerta, Titulo } from "@/components/ui";

interface Res { arquivo: string; status: "importada" | "duplicada" | "erro"; mensagem: string }
const COR = { importada: "text-emerald-700", duplicada: "text-ink-500", erro: "text-rose-700" } as const;

export default function Importar() {
  const { escritorioId, podeEmitir } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [res, setRes] = useState<Res[]>([]); const [busy, setBusy] = useState(false); const [erro, setErro] = useState("");

  async function enviar(files: FileList | null) {
    if (!files?.length) return; setBusy(true); setErro(""); setRes([]);
    try {
      const itens: { nome: string; xml: string }[] = [];
      for (const f of Array.from(files)) {
        if (/\.zip$/i.test(f.name)) {
          const zip = await JSZip.loadAsync(await f.arrayBuffer());
          for (const [nome, e] of Object.entries(zip.files)) if (!e.dir && /\.xml$/i.test(nome)) itens.push({ nome, xml: await e.async("string") });
        } else if (/\.xml$/i.test(f.name)) itens.push({ nome: f.name, xml: await f.text() });
      }
      if (!itens.length) throw new Error("Nenhum arquivo .xml encontrado.");
      const todos: Res[] = [];
      for (let i = 0; i < itens.length; i += 20) {
        const r = await api(`/api/e/${escritorioId}/importar`, { corpo: { arquivos: itens.slice(i, i + 20) } });
        todos.push(...r.resultados); setRes([...todos]);
      }
    } catch (e: any) { setErro(e.message); } finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  if (!podeEmitir) return <Alerta tom="aviso">Seu perfil é somente leitura.</Alerta>;
  const cont = (s: Res["status"]) => res.filter((r) => r.status === s).length;
  return (
    <>
      <Titulo titulo="Importar XML" sub="Traga NFS-e emitidas fora do portal (outros emissores, Emissor Nacional) para o histórico e os relatórios." />
      <div className="card p-6 space-y-4">
        <Alerta tom="info">O prestador do XML precisa estar cadastrado em <b>Empresas</b>. Notas já existentes (mesma chave de acesso) são ignoradas. Aceita vários .xml ou um .zip.</Alerta>
        <input ref={input} type="file" accept=".xml,.zip" multiple className="hidden" onChange={(e) => enviar(e.target.files)} />
        <button className="btn-primary" disabled={busy} onClick={() => input.current?.click()}><Upload size={15} /> {busy ? "Importando…" : "Escolher arquivos"}</button>
        {erro && <Alerta tom="erro">{erro}</Alerta>}
        {res.length > 0 && (<>
          <p className="text-sm"><b>{cont("importada")}</b> importada(s) · <b>{cont("duplicada")}</b> já existente(s) · <b>{cont("erro")}</b> com erro</p>
          <ul className="divide-y divide-black/5 border border-black/10 rounded-lg text-sm max-h-96 overflow-y-auto">{res.map((r, i) => <li key={i} className="px-3 py-2 flex gap-3"><span className="font-mono text-xs text-ink-500 truncate w-48 shrink-0">{r.arquivo}</span><span className={COR[r.status]}>{r.mensagem}</span></li>)}</ul>
        </>)}
      </div>
    </>
  );
}
