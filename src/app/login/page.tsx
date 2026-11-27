"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { auth, firebaseConfigurado } from "@/lib/firebase/client";
import { useApp } from "@/context/AuthContext";
import { Alerta, Campo } from "@/components/ui";

function traduzir(code: string): string {
  const m: Record<string, string> = {
    "auth/invalid-credential": "E-mail ou senha incorretos.", "auth/wrong-password": "E-mail ou senha incorretos.", "auth/user-not-found": "E-mail ou senha incorretos.",
    "auth/email-already-in-use": "Este e-mail já tem cadastro. Use “Entrar”.", "auth/weak-password": "Use uma senha com pelo menos 8 caracteres.",
    "auth/invalid-email": "E-mail inválido.", "auth/too-many-requests": "Muitas tentativas. Aguarde alguns minutos.", "auth/network-request-failed": "Sem conexão. Tente novamente.",
  };
  return m[code] || "Não foi possível concluir. Tente novamente.";
}

export default function Login() {
  const router = useRouter();
  const { user, carregando } = useApp();
  const [modo, setModo] = useState<"entrar" | "criar" | "recuperar">("entrar");
  const [email, setEmail] = useState(""); const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(""); const [info, setInfo] = useState(""); const [busy, setBusy] = useState(false);

  useEffect(() => { if (!carregando && user) router.replace("/inicio"); }, [user, carregando, router]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault(); setErro(""); setInfo(""); setBusy(true);
    try {
      if (modo === "entrar") await signInWithEmailAndPassword(auth(), email.trim(), senha);
      else if (modo === "criar") {
        if (senha.length < 8) throw { code: "auth/weak-password" };
        await createUserWithEmailAndPassword(auth(), email.trim(), senha);
      } else { await sendPasswordResetEmail(auth(), email.trim()); setInfo("Se o e-mail estiver cadastrado, você receberá o link para redefinir a senha."); }
    } catch (err: any) { setErro(traduzir(err?.code || "")); } finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen grid lg:grid-cols-2">
      <section className="hidden lg:flex flex-col justify-between bg-brand-900 text-white p-12">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-nucleo.png" alt="Núcleo Organização Contábil" className="h-14 w-auto self-start bg-white rounded-lg p-2" />
        <div>
          <h2 className="text-3xl font-bold leading-tight">Emita e gerencie NFS-e<br />de todos os seus clientes<br />em um só lugar.</h2>
          <p className="mt-4 text-brand-100 max-w-md text-sm">Padrão Nacional, certificado digital protegido, todas as atividades da lista nacional, histórico, XML e PDF a um clique.</p>
        </div>
        <p className="text-xs text-brand-200">Núcleo NFS-e — Portal do Contribuinte</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <form onSubmit={enviar} className="w-full max-w-sm space-y-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-nucleo.png" alt="Núcleo" className="h-12 w-auto lg:hidden mx-auto" />
          <div>
            <h1 className="text-xl font-bold text-brand-900">{modo === "entrar" ? "Acessar o portal" : modo === "criar" ? "Criar conta" : "Recuperar senha"}</h1>
            <p className="text-sm text-ink-500 mt-0.5">{modo === "criar" ? "Depois você cadastra seu escritório e as empresas emissoras." : "Use seu e-mail e senha."}</p>
          </div>
          {!firebaseConfigurado && <Alerta tom="aviso">Firebase não configurado. Copie <code>.env.example</code> para <code>.env.local</code> e preencha.</Alerta>}
          <Campo rotulo="E-mail"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
          {modo !== "recuperar" && <Campo rotulo="Senha"><input className="input" type="password" autoComplete={modo === "entrar" ? "current-password" : "new-password"} required minLength={modo === "criar" ? 8 : undefined} value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>}
          {erro && <Alerta tom="erro">{erro}</Alerta>}
          {info && <Alerta tom="ok">{info}</Alerta>}
          <button className="btn-primary w-full" disabled={busy || !firebaseConfigurado}>{busy ? "Aguarde…" : modo === "entrar" ? "Entrar" : modo === "criar" ? "Criar conta" : "Enviar link"}</button>
          <div className="flex justify-between text-sm">
            {modo === "entrar" ? (<><button type="button" className="text-brand-700 hover:underline" onClick={() => setModo("criar")}>Criar conta</button><button type="button" className="text-brand-700 hover:underline" onClick={() => setModo("recuperar")}>Esqueci a senha</button></>)
              : <button type="button" className="text-brand-700 hover:underline" onClick={() => setModo("entrar")}>← Voltar para entrar</button>}
          </div>
        </form>
      </section>
    </main>
  );
}
