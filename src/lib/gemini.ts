import { GoogleGenAI, Type } from "@google/genai";
import {
  calcularPortePorPeso,
  ESPECIES_VALIDAS,
  PORTES_VALIDOS,
  type EspecieAnimal,
  type PorteCao,
  type ProcessamentoAnimalResultado,
  type TermoAdocaoExtraido,
} from "@/types/cao";

const DEFAULT_IMAGE_MODEL = "gemini-2.5-flash-image";
const DEFAULT_TEXT_MODEL = "gemini-2.5-flash";

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "A variável de ambiente GEMINI_API_KEY não está configurada."
    );
  }
  return new GoogleGenAI({ apiKey });
}

/**
 * Tarefa 1: Tratamento Visual em Estúdio Minimalista via Gemini Image Editing.
 * Coloca o cão ou gato em um cenário claro, iluminado, neutro e minimalista preservando
 * rigorosamente anatomia, pelagem, manchas, cores e expressão originais.
 */
export async function tratarFotoStudio(
  imageBase64: string,
  mimeType: string
): Promise<{ base64: string; mimeType: string }> {
  const ai = createGeminiClient();
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL;

  const prompt = [
    "Você é um fotógrafo especializado em retratos de adoção de cães, gatos e equinos (cavalos, éguas e potros).",
    "Edite esta fotografia colocando o animal em um cenário fotográfico limpo, claro, acolhedor e harmonioso (para cães e gatos, estúdio minimalista com fundo infinito off-white/bege claro e iluminação difusa; para equinos, ambiente externo limpo, amplo e bem iluminado com gramado suave e fundo neutro desfocado).",
    "REGRAS INEGOCIÁVEIS DE FIDELIDADE:",
    "1. Preserve RIGOROSAMENTE a identidade exata do animal: mesma espécie, anatomia, proporções corporais, postura natural, formato das orelhas, focinho, crina/bigodes, olhos, expressão facial, textura da pelagem, cores e todas as manchas ou marcas individuais.",
    "2. NÃO altere a espécie ou raça, NÃO mude as cores da pelagem, NÃO idealize nem substitua o animal por outro.",
    "3. Remova completamente o fundo original bagunçado, grades, coleiras/cabrestos rasgados, mãos humanas ou objetos distrativos ao redor.",
    "4. Enquadre o animal de forma centralizada e harmoniosa em composição quadrada (1:1), nítida, fotorealista e com aparência editorial natural.",
  ].join("\n");

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        inlineData: {
          mimeType,
          data: imageBase64,
        },
      },
      prompt,
    ],
    config: {
      responseModalities: ["IMAGE", "TEXT"],
      imageConfig: {
        aspectRatio: "1:1",
      },
    },
  });

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const imagePart = parts.find(
    (part) => part.inlineData?.data && part.inlineData?.mimeType
  );

  if (!imagePart?.inlineData?.data) {
    const fallbackText = parts
      .map((p) => p.text)
      .filter(Boolean)
      .join(" ")
      .trim();
    throw new Error(
      fallbackText
        ? `O Gemini não retornou uma imagem tratada: ${fallbackText}`
        : "O Gemini não retornou uma imagem tratada para esta fotografia."
    );
  }

  return {
    base64: imagePart.inlineData.data,
    mimeType: imagePart.inlineData.mimeType || "image/png",
  };
}

interface BiometriaResponse {
  especie: EspecieAnimal;
  peso_aproximado: number;
  porte: PorteCao;
  justificativa: string;
}

/**
 * Tarefa 2: Análise Biométrica Visual via Gemini com saída JSON estruturada.
 * Identifica a espécie (Cachorro, Gato ou Equino), estima o peso aproximado em kg e sugere o porte.
 */
export async function analisarBiometria(
  imageBase64: string,
  mimeType: string
): Promise<BiometriaResponse> {
  const ai = createGeminiClient();
  const model = process.env.GEMINI_TEXT_MODEL?.trim() || DEFAULT_TEXT_MODEL;

  const prompt = [
    "Analise cuidadosamente o animal nesta imagem para uma ficha de adoção de cães, gatos e equinos.",
    "1. Identifique a espécie exata entre 'Cachorro', 'Gato' ou 'Equino' (cavalos, éguas, potros, pôneis, muares).",
    "2. Observe estrutura óssea, comprimento das patas/membros, profundidade do tórax, proporção da cabeça e referências visuais de escala.",
    "3. Estime o peso aproximado atual do animal em quilogramas (peso_aproximado, número decimal positivo com 1 casa decimal no máximo).",
    "4. Classifique o porte entre exatamente uma das opções: 'Pequeno', 'Médio' ou 'Grande' (para cães: até ~10 kg Pequeno, 10–25 kg Médio, >25 kg Grande; para gatos: até ~4 kg Pequeno, 4–6.5 kg Médio, >6.5 kg Grande; para equinos: pôneis/potros até ~250 kg Pequeno, 250–420 kg Médio, >420 kg Grande).",
    "5. Forneça uma justificativa breve em português (máximo 1 frase curta).",
  ].join("\n");

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        inlineData: {
          mimeType,
          data: imageBase64,
        },
      },
      prompt,
    ],
    config: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          especie: {
            type: Type.STRING,
            enum: ["Cachorro", "Gato", "Equino"],
            description: "Espécie do animal: Cachorro, Gato ou Equino.",
          },
          peso_aproximado: {
            type: Type.NUMBER,
            description: "Peso aproximado estimado do animal em quilogramas (kg).",
          },
          porte: {
            type: Type.STRING,
            enum: ["Pequeno", "Médio", "Grande"],
            description: "Classificação de porte do animal.",
          },
          justificativa: {
            type: Type.STRING,
            description: "Frase curta em português justificando a estimativa visual.",
          },
        },
        required: ["especie", "peso_aproximado", "porte", "justificativa"],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("A análise biométrica retornou uma resposta vazia.");
  }

  let parsed: Partial<BiometriaResponse>;
  try {
    parsed = JSON.parse(rawText) as Partial<BiometriaResponse>;
  } catch {
    throw new Error("Não foi possível interpretar o JSON de análise biométrica.");
  }

  const especieValida: EspecieAnimal =
    parsed.especie && ESPECIES_VALIDAS.includes(parsed.especie)
      ? parsed.especie
      : "Cachorro";

  const pesoBruto = Number(parsed.peso_aproximado);
  const pesoPadrao =
    especieValida === "Equino" ? 380 : especieValida === "Gato" ? 4 : 12;
  const pesoMaximo = especieValida === "Equino" ? 1200 : 120;
  const pesoValido =
    Number.isFinite(pesoBruto) && pesoBruto > 0 && pesoBruto < pesoMaximo
      ? Math.round(pesoBruto * 10) / 10
      : pesoPadrao;

  const porteValido: PorteCao =
    parsed.porte && PORTES_VALIDOS.includes(parsed.porte)
      ? parsed.porte
      : calcularPortePorPeso(pesoValido, especieValida);

  return {
    especie: especieValida,
    peso_aproximado: pesoValido,
    porte: porteValido,
    justificativa:
      typeof parsed.justificativa === "string" && parsed.justificativa.trim()
        ? parsed.justificativa.trim()
        : "Estimativa visual baseada nas proporções corporais do animal.",
  };
}

/**
 * Executa o tratamento visual e a análise biométrica SIMULTANEAMENTE via Promise.allSettled.
 */
export async function processarAnimalComIA(
  imageBase64: string,
  mimeType: string
): Promise<ProcessamentoAnimalResultado> {
  const [fotoResult, biometriaResult] = await Promise.allSettled([
    tratarFotoStudio(imageBase64, mimeType),
    analisarBiometria(imageBase64, mimeType),
  ]);

  const foto = fotoResult.status === "fulfilled" ? fotoResult.value : null;
  const biometria =
    biometriaResult.status === "fulfilled" ? biometriaResult.value : null;

  const avisoFoto =
    fotoResult.status === "rejected"
      ? fotoResult.reason instanceof Error
        ? fotoResult.reason.message
        : "Falha ao gerar o tratamento visual da fotografia."
      : null;

  const avisoBiometria =
    biometriaResult.status === "rejected"
      ? biometriaResult.reason instanceof Error
        ? biometriaResult.reason.message
        : "Falha ao estimar peso e porte automaticamente."
      : null;

  if (!foto && !biometria) {
    throw new Error(
      avisoFoto ||
        avisoBiometria ||
        "Não foi possível processar a imagem com a API do Gemini."
    );
  }

  return {
    fotoTratadaBase64: foto?.base64 ?? null,
    fotoTratadaMimeType: foto?.mimeType ?? null,
    especie: biometria?.especie ?? null,
    pesoAproximado: biometria?.peso_aproximado ?? null,
    porte: biometria?.porte ?? null,
    justificativaBiometrica: biometria?.justificativa ?? null,
    avisoFoto,
    avisoBiometria,
  };
}

/**
 * Refina tópicos ou rascunho rápido em um relato acolhedor e humano para adoção.
 */
export async function refinarHistoriaComIA(params: {
  rascunho: string;
  especie?: string;
  nome?: string;
  sexo?: string;
  idade?: string;
  porte?: string;
  localizacao?: string;
}): Promise<string> {
  const ai = createGeminiClient();
  const model = process.env.GEMINI_TEXT_MODEL?.trim() || DEFAULT_TEXT_MODEL;

  const contexto = [
    params.especie ? `Espécie: ${params.especie}` : "Espécie: Cachorro",
    params.nome?.trim() ? `Nome: ${params.nome.trim()}` : "Nome: ainda sem nome",
    params.sexo ? `Sexo: ${params.sexo}` : null,
    params.idade?.trim() ? `Idade: ${params.idade.trim()}` : null,
    params.porte ? `Porte: ${params.porte}` : null,
    params.localizacao?.trim() ? `Localização: ${params.localizacao.trim()}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const prompt = [
    "Você escreve descrições sensíveis, verdadeiras e acolhedoras para uma vitrine de adoção responsável de cães, gatos e equinos no Brasil.",
    "Reescreva as anotações abaixo em português do Brasil natural, fluido e carinhoso (2 parágrafos curtos, entre 55 e 110 palavras no total).",
    "Regras:",
    "- Use APENAS as informações fornecidas; não invente histórico médico, vacinas ou traços que não foram mencionados.",
    "- Evite clichês exagerados, caixa alta, emojis excessivos ou tom apelativo de pena.",
    "- Retorne apenas o texto final pronto, sem aspas, sem títulos e sem explicações extras.",
    "",
    `Dados de contexto: ${contexto}`,
    `Anotações do protetor/abrigo: ${params.rascunho}`,
  ].join("\n");

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      temperature: 0.65,
    },
  });

  const texto = response.text?.trim();
  if (!texto) {
    throw new Error("O Gemini não retornou o texto refinado.");
  }

  return texto;
}

function limparCampoTexto(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const limpo = val.trim();
  if (!limpo || /^(null|n\/a|não informado|nao informado|-|—)$/i.test(limpo)) {
    return null;
  }
  return limpo;
}

function normalizarDataIso(val: unknown): string | null {
  const s = limparCampoTexto(val);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const br = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (br) {
    const dia = br[1].padStart(2, "0");
    const mes = br[2].padStart(2, "0");
    const ano = br[3].length === 2 ? `20${br[3]}` : br[3];
    return `${ano}-${mes}-${dia}`;
  }
  return null;
}

/**
 * Tarefa 4: Leitura OCR inteligente de Termo de Adoção preenchido (PDF ou foto,
 * impresso ou manuscrito) via Gemini 2.5 Flash com saída JSON estruturada.
 */
export async function extrairDadosTermoAdocao(
  fileBase64: string,
  mimeType: string
): Promise<TermoAdocaoExtraido> {
  const ai = createGeminiClient();
  const model = process.env.GEMINI_TEXT_MODEL?.trim() || DEFAULT_TEXT_MODEL;

  const prompt = [
    "Você é um assistente administrativo da CMTU Londrina especializado em leitura de documentos (OCR), inclusive manuscritos em português do Brasil.",
    "Analise cuidadosamente este Termo de Adoção / Termo de Responsabilidade de Adoção Animal (imagem ou PDF) e extraia os dados do ADOTANTE e da adoção.",
    "REGRAS IMPORTANTES:",
    "1. Leia com máxima atenção textos digitados e manuscritos (caneta).",
    "2. NÃO invente dados. Se algum campo estiver em branco, cortado ou realmente ilegível, retorne string vazia ''.",
    "3. Para data_adocao, converta para o formato YYYY-MM-DD (ex.: '2026-12-18'). Se só houver data por extenso (ex.: 'Londrina, 15 de dezembro de 2026'), converta para '2026-12-15'.",
    "4. Para adotante_cpf, retorne os 11 dígitos (com ou sem pontuação).",
    "5. Para adotante_telefone, inclua o DDD (se não estiver escrito no termo de Londrina, use 43 apenas se houver 8 ou 9 dígitos locais).",
    "6. Separe rua/número/complemento em adotante_endereco, o bairro em adotante_bairro e a cidade/UF em adotante_cidade.",
    "7. Em observacoes, inclua número do termo/protocolo (se houver), microchip, vacinas, castração ou anotações relevantes do documento.",
  ].join("\n");

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        inlineData: {
          mimeType,
          data: fileBase64,
        },
      },
      prompt,
    ],
    config: {
      temperature: 0.1,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          data_adocao: {
            type: Type.STRING,
            description: "Data da adoção no formato YYYY-MM-DD, ou vazio.",
          },
          adotante_nome: {
            type: Type.STRING,
            description: "Nome completo do adotante, ou vazio.",
          },
          adotante_cpf: {
            type: Type.STRING,
            description: "CPF do adotante, ou vazio.",
          },
          adotante_rg: {
            type: Type.STRING,
            description: "RG do adotante, ou vazio.",
          },
          adotante_telefone: {
            type: Type.STRING,
            description: "Telefone ou WhatsApp do adotante com DDD, ou vazio.",
          },
          adotante_email: {
            type: Type.STRING,
            description: "E-mail do adotante, ou vazio.",
          },
          adotante_endereco: {
            type: Type.STRING,
            description: "Endereço (rua, número e complemento) do adotante, ou vazio.",
          },
          adotante_bairro: {
            type: Type.STRING,
            description: "Bairro do adotante, ou vazio.",
          },
          adotante_cidade: {
            type: Type.STRING,
            description: "Cidade e UF do adotante (ex.: Londrina - PR), ou vazio.",
          },
          local_adocao: {
            type: Type.STRING,
            description: "Local ou evento onde ocorreu a adoção (ex.: Feira Viva o Centro, Abrigo Municipal), ou vazio.",
          },
          observacoes: {
            type: Type.STRING,
            description: "Número do termo, microchip, vacinas, castração ou observações relevantes, ou vazio.",
          },
        },
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("A IA não conseguiu extrair texto deste documento.");
  }

  const parsed = JSON.parse(rawText) as Record<string, unknown>;

  return {
    data_adocao: normalizarDataIso(parsed.data_adocao),
    adotante_nome: limparCampoTexto(parsed.adotante_nome),
    adotante_cpf: limparCampoTexto(parsed.adotante_cpf),
    adotante_rg: limparCampoTexto(parsed.adotante_rg),
    adotante_telefone: limparCampoTexto(parsed.adotante_telefone),
    adotante_email: limparCampoTexto(parsed.adotante_email)?.toLowerCase() ?? null,
    adotante_endereco: limparCampoTexto(parsed.adotante_endereco),
    adotante_bairro: limparCampoTexto(parsed.adotante_bairro),
    adotante_cidade: limparCampoTexto(parsed.adotante_cidade),
    local_adocao: limparCampoTexto(parsed.local_adocao),
    observacoes: limparCampoTexto(parsed.observacoes),
  };
}
