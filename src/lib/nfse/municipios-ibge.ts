/** Nomes de municípios por código IBGE (capitais). Os demais aparecem pelo código. O XML da NFS-e traz só o cMun no endereço do tomador. */
export const MUNICIPIOS_IBGE: Record<string, [string, string]> = {
  "3550308": ["São Paulo", "SP"], "3304557": ["Rio de Janeiro", "RJ"], "3106200": ["Belo Horizonte", "MG"], "5300108": ["Brasília", "DF"],
  "4106902": ["Curitiba", "PR"], "4314902": ["Porto Alegre", "RS"], "4205407": ["Florianópolis", "SC"], "2927408": ["Salvador", "BA"],
  "2304400": ["Fortaleza", "CE"], "2611606": ["Recife", "PE"], "5208707": ["Goiânia", "GO"], "1302603": ["Manaus", "AM"], "1501402": ["Belém", "PA"],
  "3205309": ["Vitória", "ES"], "5002704": ["Campo Grande", "MS"], "5103403": ["Cuiabá", "MT"], "2111300": ["São Luís", "MA"], "2408102": ["Natal", "RN"],
  "2507507": ["João Pessoa", "PB"], "2704302": ["Maceió", "AL"], "2800308": ["Aracaju", "SE"], "2211001": ["Teresina", "PI"], "1100205": ["Porto Velho", "RO"],
  "1200401": ["Rio Branco", "AC"], "1600303": ["Macapá", "AP"], "1400100": ["Boa Vista", "RR"], "1721000": ["Palmas", "TO"],
  "3509502": ["Campinas", "SP"], "3518800": ["Guarulhos", "SP"], "3548708": ["São Bernardo do Campo", "SP"], "3547809": ["Santo André", "SP"],
  "3552205": ["Sorocaba", "SP"], "3543402": ["Ribeirão Preto", "SP"], "3549904": ["São José dos Campos", "SP"], "3534401": ["Osasco", "SP"],
  "3304904": ["São Gonçalo", "RJ"], "3301702": ["Duque de Caxias", "RJ"], "3303500": ["Nova Iguaçu", "RJ"], "3303302": ["Niterói", "RJ"],
};
