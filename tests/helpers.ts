import forge from "node-forge";
import type { Empresa } from "../src/lib/nfse/types";

/** Certificado autoassinado só para testes de assinatura. */
export function certificadoDeTeste() {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 86400000);
  cert.validity.notAfter = new Date(Date.now() + 86400000 * 365);
  const attrs = [{ name: "commonName", value: "EMPRESA TESTE LTDA:65450627000190" }];
  cert.setSubject(attrs); cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return { keyPem: forge.pki.privateKeyToPem(keys.privateKey), certPem: forge.pki.certificateToPem(cert), keys, cert };
}

export const EMPRESA: Empresa = {
  id: "emp1", cnpj: "65450627000190", razaoSocial: "NUCLEO ORGANIZACAO CONTABIL LTDA",
  codigoMunicipio: "3550308", regime: "simples_me_epp", regApTribSN: 1, pTotTribSN: 6, ambiente: "homologacao",
  inscricaoMunicipal: "12345678",
};
