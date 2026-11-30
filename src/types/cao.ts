export type SexoCao = "Macho" | "Fêmea";
export type PorteCao = "Pequeno" | "Médio" | "Grande";
export type StatusCao = "disponivel" | "adotado";

export interface Cao {
  id: string;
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
}

export interface ProcessamentoAnimalResultado {
  fotoTratadaBase64: string | null;
  fotoTratadaMimeType: string | null;
  pesoAproximado: number | null;
  porte: PorteCao | null;
  justificativaBiometrica: string | null;
  avisoFoto: string | null;
  avisoBiometria: string | null;
}

export const SEXOS_VALIDOS: SexoCao[] = ["Macho", "Fêmea"];
export const PORTES_VALIDOS: PorteCao[] = ["Pequeno", "Médio", "Grande"];
export const STATUS_VALIDOS: StatusCao[] = ["disponivel", "adotado"];

export const LOCAIS_SUGERIDOS_PADRAO = [
  "Abrigo Municipal",
  "Feira Viva o Centro",
  "Lar Temporário",
  "CMTU Londrina",
];

/**
 * Calcula automaticamente o porte com base no peso aproximado em kg.
 * - Até 10 kg: Pequeno
 * - Acima de 10 kg até 25 kg: Médio
 * - Acima de 25 kg: Grande
 */
export function calcularPortePorPeso(pesoKg: number): PorteCao {
  if (!Number.isFinite(pesoKg) || pesoKg <= 10) {
    return "Pequeno";
  }
  if (pesoKg <= 25) {
    return "Médio";
  }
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

export function normalizarNumeroWhatsApp(raw: string | undefined): string {
  return (raw ?? "").replace(/\D/g, "");
}

export function construirLinkWhatsApp(
  cao: Pick<Cao, "nome" | "localizacao">,
  whatsappNumber?: string
): string {
  const numero = normalizarNumeroWhatsApp(
    whatsappNumber ?? process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
  );
  const nomeParaMensagem = cao.nome?.trim() || "cãozinho sem nome";
  const mensagem = `Olá! Tenho interesse em adotar o(a) ${nomeParaMensagem}, que está em ${cao.localizacao}.`;
  const baseUrl = numero ? `https://wa.me/${numero}` : "https://wa.me/";
  return `${baseUrl}?text=${encodeURIComponent(mensagem)}`;
}
