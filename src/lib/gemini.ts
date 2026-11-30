import { GoogleGenAI, Type } from "@google/genai";
import {
  calcularPortePorPeso,
  PORTES_VALIDOS,
  type PorteCao,
  type ProcessamentoAnimalResultado,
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
 * Coloca o cão em um cenário claro, iluminado, neutro e minimalista preservando
 * rigorosamente anatomia, pelagem, manchas, cores e expressão originais.
 */
export async function tratarFotoStudio(
  imageBase64: string,
  mimeType: string
): Promise<{ base64: string; mimeType: string }> {
  const ai = createGeminiClient();
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL;

  const prompt = [
    "Você é um fotógrafo especializado em retratos de adoção de cães.",
    "Edite esta fotografia colocando o cão em um cenário de estúdio fotográfico minimalista, limpo, claro, acolhedor e neutro (fundo infinito off-white/bege muito claro e suave, iluminação natural difusa de estúdio, sombra suave e realista no chão sob as patas).",
    "REGRAS INEGOCIÁVEIS DE FIDELIDADE:",
    "1. Preserve RIGOROSAMENTE a identidade exata do cachorro: mesma anatomia, proporções corporais, postura natural, formato das orelhas, focinho, olhos, expressão facial, textura da pelagem, cores e todas as manchas ou marcas individuais.",
    "2. NÃO altere a raça, NÃO mude as cores da pelagem, NÃO idealize nem substitua o cão por outro animal.",
    "3. Remova completamente o fundo original bagunçado, grades, coleiras rasgadas, mãos humanas ou objetos distrativos ao redor.",
    "4. Enquadre o cachorro de forma centralizada e harmoniosa em composição quadrada (1:1), nítida, fotorealista e com aparência editorial natural.",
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
  peso_aproximado: number;
  porte: PorteCao;
  justificativa: string;
}

/**
 * Tarefa 2: Análise Biométrica Visual via Gemini com saída JSON estruturada.
 * Estima o peso aproximado em kg e sugere o porte (Pequeno, Médio ou Grande).
 */
export async function analisarBiometria(
  imageBase64: string,
  mimeType: string
): Promise<BiometriaResponse> {
  const ai = createGeminiClient();
  const model = process.env.GEMINI_TEXT_MODEL?.trim() || DEFAULT_TEXT_MODEL;

  const prompt = [
    "Analise cuidadosamente o cão nesta imagem para uma ficha de adoção.",
    "Observe estrutura óssea, comprimento das patas, profundidade do tórax, proporção da cabeça e quaisquer referências visuais de escala no ambiente.",
    "Estime o peso aproximado atual do animal em quilogramas (peso_aproximado, número decimal positivo com 1 casa decimal no máximo) e classifique o porte entre exatamente uma das opções: 'Pequeno' (até ~10 kg), 'Médio' (entre ~10 kg e ~25 kg) ou 'Grande' (acima de ~25 kg).",
    "Forneça também uma justificativa breve em português (máximo 1 frase curta).",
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
          peso_aproximado: {
            type: Type.NUMBER,
            description: "Peso aproximado estimado do cão em quilogramas (kg).",
          },
          porte: {
            type: Type.STRING,
            enum: ["Pequeno", "Médio", "Grande"],
            description: "Classificação de porte do cão.",
          },
          justificativa: {
            type: Type.STRING,
            description: "Frase curta em português justificando a estimativa visual.",
          },
        },
        required: ["peso_aproximado", "porte", "justificativa"],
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

  const pesoBruto = Number(parsed.peso_aproximado);
  const pesoValido =
    Number.isFinite(pesoBruto) && pesoBruto > 0 && pesoBruto < 120
      ? Math.round(pesoBruto * 10) / 10
      : 12;

  const porteValido: PorteCao =
    parsed.porte && PORTES_VALIDOS.includes(parsed.porte)
      ? parsed.porte
      : calcularPortePorPeso(pesoValido);

  return {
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
  nome?: string;
  sexo?: string;
  idade?: string;
  porte?: string;
  localizacao?: string;
}): Promise<string> {
  const ai = createGeminiClient();
  const model = process.env.GEMINI_TEXT_MODEL?.trim() || DEFAULT_TEXT_MODEL;

  const contexto = [
    params.nome?.trim() ? `Nome: ${params.nome.trim()}` : "Nome: ainda sem nome",
    params.sexo ? `Sexo: ${params.sexo}` : null,
    params.idade?.trim() ? `Idade: ${params.idade.trim()}` : null,
    params.porte ? `Porte: ${params.porte}` : null,
    params.localizacao?.trim() ? `Localização: ${params.localizacao.trim()}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const prompt = [
    "Você escreve descrições sensíveis, verdadeiras e acolhedoras para uma vitrine de adoção responsável de cães no Brasil.",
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
