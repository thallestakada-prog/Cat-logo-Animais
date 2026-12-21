export type EspecieAnimal = "Cachorro" | "Gato" | "Equino";
export type SexoCao = "Macho" | "Fêmea";
export type PorteCao = "Pequeno" | "Médio" | "Grande";
export type StatusCao = "disponivel" | "adotado";

export interface AdocaoRegistro {
  id: string;
  cao_id: string;
  data_adocao: string;
  adotante_nome: string;
  adotante_cpf: string;
  adotante_rg: string | null;
  adotante_telefone: string;
  adotante_email: string | null;
  adotante_endereco: string;
  adotante_bairro: string | null;
  adotante_cidade: string;
  local_adocao: string | null;
  observacoes: string | null;
  termo_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TermoAdocaoExtraido {
  data_adocao: string | null;
  adotante_nome: string | null;
  adotante_cpf: string | null;
  adotante_rg: string | null;
  adotante_telefone: string | null;
  adotante_email: string | null;
  adotante_endereco: string | null;
  adotante_bairro: string | null;
  adotante_cidade: string | null;
  local_adocao: string | null;
  observacoes: string | null;
}

export interface Cao {
  id: string;
  especie?: EspecieAnimal;
  nome: string | null;
  sexo: SexoCao;
  idade: string;
  peso_aproximado: number;
  porte: PorteCao;
  localizacao: string;
  historia: string;
  foto_url: string;
  status: StatusCao;
  created_at: string;
  adocao?: AdocaoRegistro | null;
}

export interface ProcessamentoAnimalResultado {
  fotoTratadaBase64: string | null;
  fotoTratadaMimeType: string | null;
  especie: EspecieAnimal | null;
  pesoAproximado: number | null;
  porte: PorteCao | null;
  justificativaBiometrica: string | null;
  avisoFoto: string | null;
  avisoBiometria: string | null;
}

export const ESPECIES_VALIDAS: EspecieAnimal[] = ["Cachorro", "Gato", "Equino"];
export const SEXOS_VALIDOS: SexoCao[] = ["Macho", "Fêmea"];
export const PORTES_VALIDOS: PorteCao[] = ["Pequeno", "Médio", "Grande"];
export const STATUS_VALIDOS: StatusCao[] = ["disponivel", "adotado"];

export const ADOCAO_HOSPITAL_NOME = "Adoção pelo Hospital";

export const LOCAIS_SUGERIDOS_PADRAO = [
  "Abrigo Municipal",
  "Hospital Veterinário",
  "Feira Viva o Centro",
  "Lar Temporário",
  "CMTU Londrina",
];

export function isAdocaoHospital(
  adocao: AdocaoRegistro | null | undefined
): boolean {
  if (!adocao) return false;
  const nomeNorm = (adocao.adotante_nome || "").trim().toLowerCase();
  const cpfDigits = (adocao.adotante_cpf || "").replace(/\D/g, "");
  return (
    nomeNorm === ADOCAO_HOSPITAL_NOME.toLowerCase() && cpfDigits.length === 0
  );
}

export function obterEspecie(
  especie: string | null | undefined
): EspecieAnimal {
  if (especie === "Gato") return "Gato";
  if (especie === "Equino") return "Equino";
  return "Cachorro";
}

/**
 * Calcula automaticamente o porte com base no peso aproximado em kg e na espécie.
 * Cachorro: <= 10 kg Pequeno | <= 25 kg Médio | > 25 kg Grande
 * Gato: <= 4 kg Pequeno | <= 6.5 kg Médio | > 6.5 kg Grande
 * Equino: <= 250 kg Pequeno | <= 420 kg Médio | > 420 kg Grande
 */
export function calcularPortePorPeso(
  pesoKg: number,
  especie: EspecieAnimal = "Cachorro"
): PorteCao {
  if (!Number.isFinite(pesoKg)) {
    return "Pequeno";
  }

  if (especie === "Gato") {
    if (pesoKg <= 4) return "Pequeno";
    if (pesoKg <= 6.5) return "Médio";
    return "Grande";
  }

  if (especie === "Equino") {
    if (pesoKg <= 250) return "Pequeno";
    if (pesoKg <= 420) return "Médio";
    return "Grande";
  }

  if (pesoKg <= 10) return "Pequeno";
  if (pesoKg <= 25) return "Médio";
  return "Grande";
}

export function obterNomeExibicao(nome: string | null | undefined): {
  texto: string;
  semNome: boolean;
} {
  const limpo = nome?.trim() ?? "";
  if (!limpo) {
    return { texto: "Aguardando um nome", semNome: true };
  }
  return { texto: limpo, semNome: false };
}

export function formatarPeso(peso: number | string): string {
  const valor = typeof peso === "string" ? Number(peso) : peso;
  if (!Number.isFinite(valor)) return "—";
  const formatado = Number.isInteger(valor)
    ? String(valor)
    : valor.toFixed(1).replace(".", ",");
  return `${formatado} kg`;
}

export function somenteDigitos(valor: string): string {
  return (valor || "").replace(/\D/g, "");
}

export function formatarCpf(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function validarCpf(valor: string): boolean {
  const d = somenteDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i += 1) soma += Number(d[i]) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  if (resto !== Number(d[9])) return false;

  soma = 0;
  for (let i = 0; i < 10; i += 1) soma += Number(d[i]) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  return resto === Number(d[10]);
}

export function formatarTelefone(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function formatarDataBr(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("pt-BR");
}

export function normalizarNumeroWhatsApp(raw: string | undefined): string {
  return (raw ?? "").replace(/\D/g, "");
}

export function construirLinkWhatsApp(
  cao: Pick<Cao, "nome" | "localizacao" | "especie">,
  whatsappNumber?: string
): string {
  const numero = normalizarNumeroWhatsApp(
    whatsappNumber ?? process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
  );
  const especie = obterEspecie(cao.especie);
  const fallbackSemNome =
    especie === "Equino"
      ? "equino sem nome"
      : especie === "Gato"
        ? "gatinho sem nome"
        : "cãozinho sem nome";
  const nomeParaMensagem = cao.nome?.trim() || fallbackSemNome;
  const mensagem = `Olá! Tenho interesse em adotar o(a) ${nomeParaMensagem}, que está em ${cao.localizacao}.`;
  const baseUrl = numero ? `https://wa.me/${numero}` : "https://wa.me/";
  return `${baseUrl}?text=${encodeURIComponent(mensagem)}`;
}
