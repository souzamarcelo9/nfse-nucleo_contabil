/** Assinatura XMLDSig (enveloped, C14N) da DPS e dos pedidos de evento. */
import { SignedXml } from "xml-crypto";

export type AlgoritmoAssinatura = "sha1" | "sha256";

const ALGORITMOS = {
  sha1: { assinatura: "http://www.w3.org/2000/09/xmldsig#rsa-sha1", digest: "http://www.w3.org/2000/09/xmldsig#sha1" },
  sha256: { assinatura: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256", digest: "http://www.w3.org/2001/04/xmlenc#sha256" },
} as const;
const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";

/** Primeiro certificado de um PEM com cadeia (o do titular, na ordem que
 * extrairPemDoPfx devolve). */
export function primeiroCertPem(certPem: string): string {
  const m = String(certPem).match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/);
  if (!m) throw new Error("Certificado inválido.");
  return m[0];
}

/** Assina um elemento por Id e anexa <Signature> como último filho da raiz.
 * DPS: infDPS dentro de DPS. Pedido de evento: infPedReg dentro de pedRegEvento. */
export function assinarElemento(
  xml: string,
  alvo: { elemento: string; raiz: string },
  privateKeyPem: string,
  certPem: string,
  algoritmo: AlgoritmoAssinatura = "sha1",
): string {
  const alg = ALGORITMOS[algoritmo];
  if (!alg) throw new Error(`Algoritmo de assinatura desconhecido: ${algoritmo}`);
  const id = xml.match(new RegExp(`<${alvo.elemento}[^>]*\\sId="([^"]+)"`))?.[1];
  if (!id) throw new Error(`${alvo.elemento} sem Id.`);
  const sig = new SignedXml({
    privateKey: privateKeyPem,
    publicCert: primeiroCertPem(certPem),
    signatureAlgorithm: alg.assinatura,
    canonicalizationAlgorithm: C14N,
  });
  sig.addReference({
    xpath: `//*[local-name(.)='${alvo.elemento}']`,
    uri: `#${id}`,
    transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", C14N],
    digestAlgorithm: alg.digest,
  });
  sig.computeSignature(xml, { location: { reference: `//*[local-name(.)='${alvo.raiz}']`, action: "append" } });
  return sig.getSignedXml();
}

export const assinarDps = (xml: string, key: string, cert: string, alg?: AlgoritmoAssinatura) =>
  assinarElemento(xml, { elemento: "infDPS", raiz: "DPS" }, key, cert, alg);

export const assinarPedidoEvento = (xml: string, key: string, cert: string, alg?: AlgoritmoAssinatura) =>
  assinarElemento(xml, { elemento: "infPedReg", raiz: "pedRegEvento" }, key, cert, alg);
