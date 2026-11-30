export interface PreparedImagePayload {
  base64: string;
  mimeType: string;
  dataUrl: string;
}

const MAX_DIMENSION = 1440;
const JPEG_QUALITY = 0.88;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Converte e redimensiona uma imagem no navegador para garantir upload rápido
 * e compatível com os limites de payload das rotas serverless (Vercel).
 */
export async function prepareImageForUpload(
  file: File
): Promise<PreparedImagePayload> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Envie uma imagem nos formatos JPG, PNG ou WebP.");
  }

  if (file.size > 15 * 1024 * 1024) {
    throw new Error("A imagem excede o limite máximo de 15 MB.");
  }

  const originalDataUrl = await readFileAsDataUrl(file);

  // Se já for leve (<= 1.8MB), ainda verificamos dimensões para não enviar 4K bruto
  const img = await loadHtmlImage(originalDataUrl);
  const needsResize =
    img.width > MAX_DIMENSION ||
    img.height > MAX_DIMENSION ||
    file.size > 1.8 * 1024 * 1024;

  if (!needsResize) {
    const [, base64 = ""] = originalDataUrl.split(",");
    return {
      base64,
      mimeType: file.type,
      dataUrl: originalDataUrl,
    };
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const [, base64 = ""] = originalDataUrl.split(",");
    return {
      base64,
      mimeType: file.type,
      dataUrl: originalDataUrl,
    };
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  const outputMime = file.type === "image/png" ? "image/png" : "image/jpeg";
  const compressedDataUrl = canvas.toDataURL(outputMime, JPEG_QUALITY);
  const [, base64 = ""] = compressedDataUrl.split(",");

  return {
    base64,
    mimeType: outputMime,
    dataUrl: compressedDataUrl,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Não foi possível ler o arquivo de imagem."));
      }
    };
    reader.onerror = () =>
      reject(new Error("Erro ao ler o arquivo selecionado."));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("Não foi possível decodificar a imagem enviada."));
    img.src = src;
  });
}
