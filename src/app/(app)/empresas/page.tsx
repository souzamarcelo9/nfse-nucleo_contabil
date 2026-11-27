"use client";
import Link from "next/link";
import { Building2, Plus, ShieldCheck, ShieldAlert } from "lucide-react";
import { useApp } from "@/context/AuthContext";
import { Titulo, Vazio } from "@/components/ui";
import { mascaraCpfCnpj } from "@/lib/formatos";
import { AMBIENTES } from "@/lib/nfse/types";

export default function Empresas() {
  const { empresas, ehAdmin } = useApp();
  return (
    <>
      <Titulo titulo="Empresas emissoras" sub="Clientes do escritório que emitem NFS-e por este portal." acao={ehAdmin && <Link href="/empresas/nova" className="btn-primary"><Plus size={16} /> Nova empresa</Link>} />
      <div className="card overflow-x-auto">
        {empresas.length === 0 ? <Vazio titulo="Nenhuma empresa cadastrada" texto="Cadastre a primeira empresa, importe o certificado A1 e emita uma nota de teste." acao={ehAdmin && <Link href="/empresas/nova" className="btn-primary">Cadastrar empresa</Link>} /> : (
          <table className="w-full"><thead><tr><th className="th">Empresa</th><th className="th">CNPJ</th><th className="th">Ambiente</th><th className="th">Certificado</th></tr></thead>
            <tbody>{empresas.map((e) => (
              <tr key={e.id} className="hover:bg-ink-50">
                <td className="td"><Link href={`/empresas/${e.id}`} className="font-semibold text-brand-800 hover:underline inline-flex items-center gap-2"><Building2 size={15} />{e.razaoSocial}</Link>{e.ativo === false && <span className="ml-2 text-xs text-ink-500">(inativa)</span>}</td>
                <td className="td tabular-nums">{mascaraCpfCnpj(e.cnpj)}</td>
                <td className="td">{AMBIENTES[e.ambiente]?.curto}</td>
                <td className="td">{e.certificado?.status === "configurado" ? <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-semibold"><ShieldCheck size={14} /> até {new Date(e.certificado.validoAte || "").toLocaleDateString("pt-BR")}</span> : <span className="inline-flex items-center gap-1 text-amber-700 text-xs font-semibold"><ShieldAlert size={14} /> pendente</span>}</td>
              </tr>))}</tbody></table>
        )}
      </div>
    </>
  );
}
