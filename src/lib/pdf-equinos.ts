import { inflateSync } from "node:zlib";
import {
  calcularPortePorPeso,
  type PorteCao,
  type SexoCao,
} from "@/types/cao";

export interface EquinoExtraidoPdf {
  pagina: number;
  nome: string;
  subtipo: string; // Égua, Potra, Cavalo, Garanhão, Potro, Mula
  sexo: SexoCao;
  idade: string;
  peso_aproximado: number;
  porte: PorteCao;
  microchip: string | null;
  disponivel_pdf: boolean;
  tem_foto: boolean;
  foto_base64: string | null;
  foto_mime_type: string | null;
  historia_sugerida: string;
  ja_cadastrado?: boolean;
}

export interface AnalisePdfEquinosResultado {
  total_paginas: number;
  animais: EquinoExtraidoPdf[];
  resumo: {
    total_encontrados: number;
    disponiveis_com_foto: number;
    sem_foto: number;
    indisponiveis: number;
  };
}

interface PdfObject {
  num: number;
  dict: string;
  stream: Buffer | null;
}

/**
 * Faz parsing dos objetos indiretos (`N 0 obj ... endobj`) de um buffer PDF,
 * preservando os bytes exatos de cada stream (JPEG ou FlateDecode).
 */
function parseObjetosPdf(buffer: Buffer): Map<number, PdfObject> {
  const objetos = new Map<number, PdfObject>();
  const latin = buffer.toString("latin1");
  const objRegex = /(\d+)\s+(\d+)\s+obj\b/g;

  let match: RegExpExecArray | null;
  while ((match = objRegex.exec(latin)) !== null) {
    const num = Number(match[1]);
    const bodyStart = match.index + match[0].length;
    const endIdx = latin.indexOf("endobj", bodyStart);
    if (endIdx === -1) continue;

    // Verifica se há "stream" dentro deste objeto
    const streamRel = latin.indexOf("stream", bodyStart);
    if (streamRel !== -1 && streamRel < endIdx) {
      const dict = latin.slice(bodyStart, streamRel);
      let dataStart = streamRel + 6;
      if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) {
        dataStart += 2;
      } else if (buffer[dataStart] === 0x0a) {
        dataStart += 1;
      }

      const endStreamIdx = latin.indexOf("endstream", dataStart);
      if (endStreamIdx !== -1 && endStreamIdx <= endIdx) {
        let dataEnd = endStreamIdx;
        if (dataEnd > dataStart && buffer[dataEnd - 1] === 0x0a) dataEnd -= 1;
        if (dataEnd > dataStart && buffer[dataEnd - 1] === 0x0d) dataEnd -= 1;

        objetos.set(num, {
          num,
          dict,
          stream: buffer.subarray(dataStart, dataEnd),
        });
        objRegex.lastIndex = endIdx + 6;
        continue;
      }
    }

    objetos.set(num, {
      num,
      dict: latin.slice(bodyStart, endIdx),
      stream: null,
    });
    objRegex.lastIndex = endIdx + 6;
  }

  return objetos;
}

function descomprimirStream(obj: PdfObject | undefined): Buffer {
  if (!obj?.stream) return Buffer.alloc(0);
  if (/\/FlateDecode\b/.test(obj.dict)) {
    try {
      return inflateSync(obj.stream);
    } catch {
      return Buffer.alloc(0);
    }
  }
  return obj.stream;
}

function extrairMapaToUnicode(cmapTexto: string): Map<number, string> {
  const mapa = new Map<number, string>();
  const bfcharRegex = /<([0-9A-Fa-f]{2,4})>\s*<([0-9A-Fa-f]{4})>/g;
  let m: RegExpExecArray | null;
  while ((m = bfcharRegex.exec(cmapTexto)) !== null) {
    const code = parseInt(m[1], 16);
    const unicode = parseInt(m[2], 16);
    if (unicode > 0) {
      mapa.set(code, String.fromCodePoint(unicode));
    }
  }
  return mapa;
}

function decodificarStringPdfLiteral(
  raw: string,
  fontMap: Map<number, string> | undefined
): string {
  const bytes: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next >= "0" && next <= "7") {
        // Escape octal até 3 dígitos (ex: \001)
        let oct = next;
        let j = i + 2;
        while (j < raw.length && j < i + 4 && raw[j] >= "0" && raw[j] <= "7") {
          oct += raw[j];
          j++;
        }
        bytes.push(parseInt(oct, 8));
        i = j - 1;
      } else if (next === "n") {
        bytes.push(0x0a);
        i++;
      } else if (next === "r") {
        bytes.push(0x0d);
        i++;
      } else if (next === "t") {
        bytes.push(0x09);
        i++;
      } else {
        bytes.push(next.charCodeAt(0));
        i++;
      }
    } else {
      bytes.push(raw.charCodeAt(i) & 0xff);
    }
  }

  let out = "";
  for (const b of bytes) {
    if (fontMap && fontMap.has(b)) {
      out += fontMap.get(b)!;
    } else if (b >= 32) {
      out += String.fromCharCode(b);
    }
  }
  return out;
}

function extrairTextosPagina(
  contentTexto: string,
  fontMapPorAlias: Map<string, Map<number, string>>
): string[] {
  const linhas: string[] = [];
  let fonteAtual = "";

  // Varre seleções de fonte (/F2+0 10 Tf) e operadores de texto ((...) Tj ou [(...)] TJ)
  const tokenRegex =
    /\/([^\s/\[\]()<>]+)\s+[\d.]+\s+Tf|\(((?:\\.|[^\\()])*)\)\s*Tj|\[((?:[^\[\]]|\((?:\\.|[^\\()])*\))*)\]\s*TJ/g;
  let m: RegExpExecArray | null;

  while ((m = tokenRegex.exec(contentTexto)) !== null) {
    if (m[1]) {
      fonteAtual = m[1];
    } else if (m[2] !== undefined) {
      const decoded = decodificarStringPdfLiteral(
        m[2],
        fontMapPorAlias.get(fonteAtual)
      ).trim();
      if (decoded) linhas.push(decoded);
    } else if (m[3] !== undefined) {
      const innerRegex = /\(((?:\\.|[^\\()])*)\)/g;
      let im: RegExpExecArray | null;
      let combined = "";
      while ((im = innerRegex.exec(m[3])) !== null) {
        combined += decodificarStringPdfLiteral(
          im[1],
          fontMapPorAlias.get(fonteAtual)
        );
      }
      const trimmed = combined.trim();
      if (trimmed) linhas.push(trimmed);
    }
  }

  return linhas;
}

function listarPaginasEmOrdem(objetos: Map<number, PdfObject>): PdfObject[] {
  // Procura árvore /Type /Pages com /Kids
  const raizPages = Array.from(objetos.values()).find(
    (o) => /\/Type\s*\/Pages\b/.test(o.dict) && !/\/Parent\b/.test(o.dict)
  );

  const ordenadas: PdfObject[] = [];
  const visitados = new Set<number>();

  function visitar(obj: PdfObject | undefined) {
    if (!obj || visitados.has(obj.num)) return;
    visitados.add(obj.num);

    if (/\/Type\s*\/Page\b(?!s)/.test(obj.dict)) {
      ordenadas.push(obj);
      return;
    }

    const kidsMatch = obj.dict.match(/\/Kids\s*\[([^\]]*)\]/);
    if (kidsMatch) {
      const refRegex = /(\d+)\s+\d+\s+R/g;
      let rm: RegExpExecArray | null;
      while ((rm = refRegex.exec(kidsMatch[1])) !== null) {
        visitar(objetos.get(Number(rm[1])));
      }
    }
  }

  if (raizPages) {
    visitar(raizPages);
  }

  if (ordenadas.length > 0) return ordenadas;

  return Array.from(objetos.values())
    .filter((o) => /\/Type\s*\/Page\b(?!s)/.test(o.dict))
    .sort((a, b) => a.num - b.num);
}

function classificarSubtipoEquino(subtipoBruto: string): {
  subtipo: string;
  sexo: SexoCao;
  idade: string;
} {
  const norm = subtipoBruto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (norm.includes("potra")) {
    return { subtipo: "Potra", sexo: "Fêmea", idade: "Potra (jovem)" };
  }
  if (norm.includes("potro")) {
    return { subtipo: "Potro", sexo: "Macho", idade: "Potro (jovem)" };
  }
  if (norm.includes("egua")) {
    return { subtipo: "Égua", sexo: "Fêmea", idade: "Adulto" };
  }
  if (norm.includes("garanhao")) {
    return { subtipo: "Garanhão", sexo: "Macho", idade: "Adulto (Garanhão)" };
  }
  if (norm.includes("mula")) {
    return { subtipo: "Mula", sexo: "Fêmea", idade: "Adulto" };
  }
  if (norm.includes("burro")) {
    return { subtipo: "Burro", sexo: "Macho", idade: "Adulto" };
  }
  return { subtipo: "Cavalo", sexo: "Macho", idade: "Adulto" };
}

/**
 * Extrai automaticamente todos os equinos (foto JPEG, identificação, categoria/sexo,
 * peso informado, porte calculado, microchip e disponibilidade) de um Catálogo de Equinos em PDF.
 */
export function extrairEquinosDoPdf(buffer: Buffer): AnalisePdfEquinosResultado {
  const objetos = parseObjetosPdf(buffer);
  const paginas = listarPaginasEmOrdem(objetos);

  if (paginas.length === 0) {
    throw new Error("Não foi possível ler as páginas deste arquivo PDF.");
  }

  // Pré-computa mapas ToUnicode de todos os objetos de fonte
  const mapaToUnicodePorObj = new Map<number, Map<number, string>>();
  for (const obj of objetos.values()) {
    const tuMatch = obj.dict.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
    if (tuMatch) {
      const cmapBuf = descomprimirStream(objetos.get(Number(tuMatch[1])));
      if (cmapBuf.length > 0) {
        mapaToUnicodePorObj.set(
          obj.num,
          extrairMapaToUnicode(cmapBuf.toString("latin1"))
        );
      }
    }
  }

  const animais: EquinoExtraidoPdf[] = [];

  for (let i = 0; i < paginas.length; i++) {
    const paginaObj = paginas[i];
    const paginaNum = i + 1;

    // Resolve /Resources (direto ou indireto)
    let resourcesTexto = paginaObj.dict;
    const resRef = paginaObj.dict.match(/\/Resources\s+(\d+)\s+\d+\s+R/);
    if (resRef) {
      resourcesTexto = objetos.get(Number(resRef[1]))?.dict || paginaObj.dict;
    }

    // Mapeia fontes desta página (/F2+0 -> ToUnicode map)
    const fontMapPorAlias = new Map<string, Map<number, string>>();
    const fontBlockMatch = resourcesTexto.match(/\/Font\s*<<([\s\S]*?)>>/);
    if (fontBlockMatch) {
      const fRefRegex = /\/([^\s/\[\]()<>]+)\s+(\d+)\s+\d+\s+R/g;
      let fm: RegExpExecArray | null;
      while ((fm = fRefRegex.exec(fontBlockMatch[1])) !== null) {
        const map = mapaToUnicodePorObj.get(Number(fm[2]));
        if (map) fontMapPorAlias.set(fm[1], map);
      }
    }

    // Lê streams de conteúdo da página
    const contentRefs: number[] = [];
    const singleContent = paginaObj.dict.match(/\/Contents\s+(\d+)\s+\d+\s+R/);
    if (singleContent) {
      contentRefs.push(Number(singleContent[1]));
    } else {
      const arrayContent = paginaObj.dict.match(/\/Contents\s*\[([^\]]*)\]/);
      if (arrayContent) {
        const refRegex = /(\d+)\s+\d+\s+R/g;
        let rm: RegExpExecArray | null;
        while ((rm = refRegex.exec(arrayContent[1])) !== null) {
          contentRefs.push(Number(rm[1]));
        }
      }
    }

    const textoStream = contentRefs
      .map((ref) => descomprimirStream(objetos.get(ref)).toString("latin1"))
      .join("\n");

    const linhas = extrairTextosPagina(textoStream, fontMapPorAlias);
    const textoCompleto = linhas.join("\n");

    // Ignora capa ou páginas que não sejam ficha de animal
    const animalMatch = linhas.find((l) => /^Animal\s+\d+/i.test(l));
    if (!animalMatch) {
      continue;
    }

    const disponivelPdf = !/\bINDISPON[IÍ]VEL\b/i.test(textoCompleto);

    // Subtipo (Égua, Potra, Cavalo, Garanhão, Potro, Mula)
    const subtipoLinha =
      linhas.find((l) =>
        /^(égua|egua|potra|potro|cavalo|garanhão|garanhao|mula|burro)\b/i.test(l)
      ) || "Cavalo";
    const { subtipo, sexo, idade } = classificarSubtipoEquino(subtipoLinha);

    // Peso informado (ex: "240 kg")
    let pesoAproximado = 350;
    const pesoMatch = textoCompleto.match(/(\d+(?:[.,]\d+)?)\s*kg\b/i);
    if (pesoMatch) {
      const parsedPeso = Number(pesoMatch[1].replace(",", "."));
      if (Number.isFinite(parsedPeso) && parsedPeso > 0 && parsedPeso <= 1500) {
        pesoAproximado = Math.round(parsedPeso * 10) / 10;
      }
    }
    const porte = calcularPortePorPeso(pesoAproximado, "Equino");

    // Microchip (sequência de 10 a 18 dígitos)
    const chipMatch = textoCompleto.match(/\b(\d{10,18})\b/);
    const microchip = chipMatch ? chipMatch[1] : null;

    // Extrai a primeira imagem JPEG embutida na página (/XObject -> /DCTDecode, inclusive [/FlateDecode /DCTDecode])
    let fotoBase64: string | null = null;
    const xobjBlockMatch = resourcesTexto.match(/\/XObject\s*<<([\s\S]*?)>>/);
    if (xobjBlockMatch) {
      const xRefRegex = /\/([^\s/\[\]()<>]+)\s+(\d+)\s+\d+\s+R/g;
      let xm: RegExpExecArray | null;
      while ((xm = xRefRegex.exec(xobjBlockMatch[1])) !== null) {
        const imgObj = objetos.get(Number(xm[2]));
        if (
          imgObj?.stream &&
          imgObj.stream.length > 2000 &&
          /\/DCTDecode\b/.test(imgObj.dict)
        ) {
          const jpegBytes = /\/FlateDecode\b/.test(imgObj.dict)
            ? descomprimirStream(imgObj)
            : imgObj.stream;
          if (
            jpegBytes.length > 2000 &&
            jpegBytes[0] === 0xff &&
            jpegBytes[1] === 0xd8
          ) {
            fotoBase64 = jpegBytes.toString("base64");
            break;
          }
        }
      }
    }

    const artigo = sexo === "Fêmea" ? "disponível" : "disponível";
    const historiaSugerida = [
      `${subtipo} ${artigo} para adoção responsável pela Diretoria de Bem-Estar Animal da CMTU Londrina.`,
      `Identificação no catálogo: ${animalMatch}${microchip ? ` • Microchip: ${microchip}` : ""}.`,
      `Peso informado: ${pesoAproximado} kg (Porte ${porte}).`,
    ].join(" ");

    animais.push({
      pagina: paginaNum,
      nome: `${animalMatch} (${subtipo})`,
      subtipo,
      sexo,
      idade,
      peso_aproximado: pesoAproximado,
      porte,
      microchip,
      disponivel_pdf: disponivelPdf,
      tem_foto: Boolean(fotoBase64),
      foto_base64: fotoBase64,
      foto_mime_type: fotoBase64 ? "image/jpeg" : null,
      historia_sugerida: historiaSugerida,
    });
  }

  if (animais.length === 0) {
    throw new Error(
      "Nenhuma ficha de equino foi identificada neste PDF. Verifique se o arquivo é o Catálogo de Equinos da CMTU."
    );
  }

  const disponiveisComFoto = animais.filter(
    (a) => a.disponivel_pdf && a.tem_foto
  ).length;
  const semFoto = animais.filter((a) => !a.tem_foto).length;
  const indisponiveis = animais.filter((a) => !a.disponivel_pdf).length;

  return {
    total_paginas: paginas.length,
    animais,
    resumo: {
      total_encontrados: animais.length,
      disponiveis_com_foto: disponiveisComFoto,
      sem_foto: semFoto,
      indisponiveis,
    },
  };
}
