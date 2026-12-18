import crypto from "crypto";

const DEFAULT_CLOUDINARY_FOLDER = "cat-logo-animais/fotos-caes";

function getCloudinaryConfig() {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();
  const folder = (
    process.env.CLOUDINARY_FOLDER || DEFAULT_CLOUDINARY_FOLDER
  ).trim();

  return { cloudName, apiKey, apiSecret, folder };
}

export function isCloudinaryConfigured(): boolean {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  return Boolean(cloudName && apiKey && apiSecret);
}

function gerarAssinaturaCloudinary(
  params: Record<string, string>,
  apiSecret: string
): string {
  const toSign = Object.keys(params)
    .filter((key) => params[key] !== "" && params[key] !== undefined)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(`${toSign}${apiSecret}`)
    .digest("hex");
}

function otimizarUrlCloudinary(secureUrl: string): string {
  if (!secureUrl.includes("/image/upload/")) return secureUrl;
  if (secureUrl.includes("/image/upload/f_auto")) return secureUrl;
  return secureUrl.replace(
    "/image/upload/",
    "/image/upload/f_auto,q_auto,w_1200,c_limit/"
  );
}

/**
 * Faz upload assinado da foto do animal para o Cloudinary com otimização automática
 * de formato e qualidade (WebP/AVIF via f_auto,q_auto), eliminando consumo de tráfego do Supabase.
 */
export async function uploadFotoParaCloudinary(params: {
  buffer: Buffer;
  mimeType: string;
}): Promise<{ url: string; publicId: string }> {
  const { cloudName, apiKey, apiSecret, folder } = getCloudinaryConfig();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Credenciais do Cloudinary não configuradas.");
  }

  const publicId = `cao_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = gerarAssinaturaCloudinary(
    { folder, public_id: publicId, timestamp },
    apiSecret
  );

  const ext =
    params.mimeType === "image/png"
      ? "png"
      : params.mimeType === "image/webp"
        ? "webp"
        : "jpg";

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], {
    type: params.mimeType || "image/jpeg",
  });
  formData.append("file", blob, `${publicId}.${ext}`);
  formData.append("api_key", apiKey);
  formData.append("timestamp", timestamp);
  formData.append("folder", folder);
  formData.append("public_id", publicId);
  formData.append("signature", signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
  const response = await fetch(endpoint, {
    method: "POST",
    body: formData,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    secure_url?: string;
    public_id?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.secure_url) {
    throw new Error(
      payload.error?.message ||
        `Erro ao enviar imagem para o Cloudinary (HTTP ${response.status}).`
    );
  }

  return {
    url: otimizarUrlCloudinary(payload.secure_url),
    publicId: payload.public_id || `${folder}/${publicId}`,
  };
}

/**
 * Faz upload assinado do Termo de Adoção preenchido (foto ou PDF <= 10 MB)
 * para a pasta `cat-logo-animais/termos-adocao` no Cloudinary.
 */
export async function uploadTermoAdocaoCloudinary(params: {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
}): Promise<{ url: string; publicId: string }> {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Credenciais do Cloudinary não configuradas.");
  }

  if (params.buffer.byteLength > 10 * 1024 * 1024) {
    throw new Error("O arquivo do termo excede o limite de 10 MB.");
  }

  const mime = (params.mimeType || "").toLowerCase();
  const isImage = mime.startsWith("image/") && !mime.includes("svg");
  const resourceType = isImage ? "image" : "raw";
  const folder = "cat-logo-animais/termos-adocao";
  const ext =
    mime === "application/pdf"
      ? "pdf"
      : mime === "image/png"
        ? "png"
        : mime === "image/webp"
          ? "webp"
          : "jpg";

  const baseId = `termo_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const publicId = isImage ? baseId : `${baseId}.${ext}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = gerarAssinaturaCloudinary(
    { folder, public_id: publicId, timestamp },
    apiSecret
  );

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], {
    type: mime || "application/octet-stream",
  });
  formData.append("file", blob, params.fileName || `${baseId}.${ext}`);
  formData.append("api_key", apiKey);
  formData.append("timestamp", timestamp);
  formData.append("folder", folder);
  formData.append("public_id", publicId);
  formData.append("signature", signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`;
  const response = await fetch(endpoint, {
    method: "POST",
    body: formData,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    secure_url?: string;
    public_id?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.secure_url) {
    throw new Error(
      payload.error?.message ||
        `Erro ao arquivar termo no Cloudinary (HTTP ${response.status}).`
    );
  }

  return {
    url: isImage
      ? payload.secure_url.replace(
          "/image/upload/",
          "/image/upload/f_auto,q_auto,w_1600,c_limit/"
        )
      : payload.secure_url,
    publicId: payload.public_id || `${folder}/${publicId}`,
  };
}

/**
 * Gera parâmetros assinados (sem expor API Secret) para upload direto do navegador
 * ao Cloudinary, contornando o limite de 4,5 MB das rotas serverless da Vercel.
 */
export function gerarAssinaturaUploadTermo(params: {
  mimeType: string;
}): {
  cloudName: string;
  apiKey: string;
  timestamp: string;
  folder: string;
  publicId: string;
  signature: string;
  resourceType: "image" | "raw";
  uploadUrl: string;
} {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Credenciais do Cloudinary não configuradas.");
  }

  const mime = (params.mimeType || "").toLowerCase();
  const isImage = mime.startsWith("image/") && !mime.includes("svg");
  const resourceType: "image" | "raw" = isImage ? "image" : "raw";
  const folder = "cat-logo-animais/termos-adocao";
  const ext =
    mime === "application/pdf"
      ? "pdf"
      : mime === "image/png"
        ? "png"
        : mime === "image/webp"
          ? "webp"
          : "jpg";

  const baseId = `termo_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const publicId = isImage ? baseId : `${baseId}.${ext}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = gerarAssinaturaCloudinary(
    { folder, public_id: publicId, timestamp },
    apiSecret
  );

  return {
    cloudName,
    apiKey,
    timestamp,
    folder,
    publicId,
    signature,
    resourceType,
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`,
  };
}

/**
 * Extrai o public_id de uma URL do Cloudinary para permitir exclusão limpa.
 */
export function extrairPublicIdCloudinary(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith("cloudinary.com")) return null;
    const marker = "/image/upload/";
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;

    let rest = parsed.pathname.slice(idx + marker.length);
    // Remove transformações (ex.: f_auto,q_auto,w_1200,c_limit/) e versão (ex.: v1700000000/)
    const segments = rest.split("/").filter(Boolean);
    while (
      segments.length > 1 &&
      (segments[0].includes(",") || /^v\d+$/.test(segments[0]))
    ) {
      segments.shift();
    }
    rest = segments.join("/");
    // Remove extensão final (.jpg, .png, .webp)
    return rest.replace(/\.[a-zA-Z0-9]+$/, "") || null;
  } catch {
    return null;
  }
}

/**
 * Remove uma imagem do Cloudinary a partir do public_id (melhor esforço).
 */
export async function removerFotoCloudinary(publicId: string): Promise<void> {
  if (!isCloudinaryConfigured() || !publicId) return;
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();

  try {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = gerarAssinaturaCloudinary(
      { public_id: publicId, timestamp },
      apiSecret
    );

    const formData = new FormData();
    formData.append("public_id", publicId);
    formData.append("api_key", apiKey);
    formData.append("timestamp", timestamp);
    formData.append("signature", signature);

    await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
      {
        method: "POST",
        body: formData,
      }
    );
  } catch {
    // Remoção no Cloudinary é best-effort para não travar a exclusão do registro
  }
}
