import "server-only";
import forge from "node-forge";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { projectId } from "./firebaseAdmin";
import { apenasDigitos } from "@/lib/nfse/util";

let cliente: SecretManagerServiceClient | null = null;
function sm() {
  if (cliente) return cliente;
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  cliente = b64
    ? new SecretManagerServiceClient({ credentials: JSON.parse(Buffer.from(b64, "base64").toString("utf8")) })
    : new SecretManagerServiceClient();
  return cliente;
}

export const nomeSecret = (escritorioId: string, empresaId: string) => `nfse-cert-${escritorioId}-${empresaId}`.slice(0, 255);

/** Extrai chave privada e cadeia em PEM de um .pfx/.p12. O certificado do titular vem primeiro. */
export function extrairPemDoPfx(pfx: Buffer, senha: string): { key: string; cert: string; titular: string; cnpj: string | null; validoAte: string } {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(pfx.toString("binary")));
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, senha);
  } catch {
    throw new Error("Não foi possível abrir o certificado. Confira o arquivo e a senha.");
  }
  const oids = forge.pki.oids;
  const bagsChave = [
    ...(p12.getBags({ bagType: oids.pkcs8ShroudedKeyBag })[oids.pkcs8ShroudedKeyBag as string] || []),
    ...(p12.getBags({ bagType: oids.keyBag })[oids.keyBag as string] || []),
  ];
  const bagsCert = (p12.getBags({ bagType: oids.certBag })[oids.certBag as string] || []).filter((b) => b.cert);
  const chave = bagsChave[0]?.key as forge.pki.rsa.PrivateKey | undefined;
  if (!chave || !bagsCert.length) throw new Error("O arquivo não contém chave privada e certificado.");
  const bate = (c: forge.pkcs12.Bag) => (c.cert!.publicKey as forge.pki.rsa.PublicKey).n.equals(chave.n);
  const ordenados = [...bagsCert.filter(bate), ...bagsCert.filter((c) => !bate(c))];
  const folha = ordenados[0].cert!;
  const cn = String(folha.subject.getField("CN")?.value || "");
  const cnpj = cn.match(/:(\d{14})$/)?.[1] || cn.match(/(\d{14})/)?.[1] || null;
  return {
    key: forge.pki.privateKeyToPem(chave),
    cert: ordenados.map((c) => forge.pki.certificateToPem(c.cert!)).join(""),
    titular: cn.replace(/:\d{11,14}$/, ""),
    cnpj,
    validoAte: folha.validity.notAfter.toISOString(),
  };
}

export async function gravarCertificado(escritorioId: string, empresaId: string, pfxBase64: string, senha: string) {
  const parent = `projects/${projectId()}`;
  const nome = nomeSecret(escritorioId, empresaId);
  const caminho = `${parent}/secrets/${nome}`;
  try {
    await sm().getSecret({ name: caminho });
  } catch {
    await sm().createSecret({ parent, secretId: nome, secret: { replication: { automatic: {} } } });
  }
  await sm().addSecretVersion({ parent: caminho, payload: { data: Buffer.from(JSON.stringify({ pfxBase64, senha }), "utf8") } });
}

export async function lerCredencial(escritorioId: string, empresaId: string): Promise<{ keyPem: string; certPem: string }> {
  const [v] = await sm().accessSecretVersion({ name: `projects/${projectId()}/secrets/${nomeSecret(escritorioId, empresaId)}/versions/latest` });
  const { pfxBase64, senha } = JSON.parse(Buffer.from(v.payload!.data as Uint8Array | string).toString("utf8"));
  const { key, cert } = extrairPemDoPfx(Buffer.from(pfxBase64, "base64"), senha);
  return { keyPem: key, certPem: cert };
}

export async function apagarCertificado(escritorioId: string, empresaId: string) {
  try { await sm().deleteSecret({ name: `projects/${projectId()}/secrets/${nomeSecret(escritorioId, empresaId)}` }); } catch { /* já não existe */ }
}

export const cnpjDoCertificadoConfere = (cnpjCert: string | null, cnpjEmpresa: string) =>
  !cnpjCert || apenasDigitos(cnpjCert) === apenasDigitos(cnpjEmpresa);
