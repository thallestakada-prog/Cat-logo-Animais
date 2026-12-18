import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  isCloudinaryConfigured,
  uploadTermoAdocaoCloudinary,
} from "@/lib/cloudinary";
import { extrairDadosTermoAdocao } from "@/lib/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

function isSafeCloudinaryUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com"
    );
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const contentType = (request.headers.get("content-type") || "").toLowerCase();

    // Caminho 1 (preferencial): JSON com termo_url já enviado direto ao Cloudinary
    // Evita completamente o limite de 4,5 MB de payload da Vercel (funciona até 10 MB!)
    if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => null)) as {
        termo_url?: string;
        mimeType?: string;
      } | null;

      const termoUrl = (body?.termo_url || "").trim();
      const mimeRaw = (body?.mimeType || "").toLowerCase();
      const mimeType =
        mimeRaw === "image/jpg"
          ? "image/jpeg"
          : ALLOWED_MIMES.has(mimeRaw)
            ? mimeRaw
            : termoUrl.toLowerCase().endsWith(".pdf")
              ? "application/pdf"
              : "image/jpeg";

      if (!termoUrl || !isSafeCloudinaryUrl(termoUrl)) {
        return NextResponse.json(
          { error: "URL do Termo de Adoção inválida." },
          { status: 400 }
        );
      }

      // Para imagens no Cloudinary, pedimos uma versão otimizada (w_1600,q_auto) para OCR rápido
      const urlParaLeitura =
        mimeType !== "application/pdf" &&
        termoUrl.includes("/image/upload/") &&
        !termoUrl.includes("/image/upload/f_auto")
          ? termoUrl.replace(
              "/image/upload/",
              "/image/upload/f_auto,q_auto,w_1600,c_limit/"
            )
          : termoUrl;

      const fileRes = await fetch(urlParaLeitura, { cache: "no-store" });
      if (!fileRes.ok) {
        throw new Error(
          `Não foi possível baixar o documento arquivado (HTTP ${fileRes.status}).`
        );
      }

      const arrayBuffer = await fileRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      if (buffer.byteLength === 0) {
        throw new Error("O arquivo enviado está vazio.");
      }

      const detectedContentType = (
        fileRes.headers.get("content-type") || mimeType
      )
        .split(";")[0]
        .trim()
        .toLowerCase();
      const finalMime =
        detectedContentType === "application/pdf" ||
        detectedContentType.startsWith("image/")
          ? detectedContentType
          : mimeType;

      const dados = await extrairDadosTermoAdocao(
        buffer.toString("base64"),
        finalMime
      );

      const urlFinal =
        mimeType !== "application/pdf" &&
        termoUrl.includes("/image/upload/") &&
        !termoUrl.includes("/image/upload/f_auto")
          ? termoUrl.replace(
              "/image/upload/",
              "/image/upload/f_auto,q_auto,w_1600,c_limit/"
            )
          : termoUrl;

      return NextResponse.json({
        dados,
        termo_url: urlFinal,
        aviso_upload: null,
      });
    }

    // Caminho 2 (fallback): FormData direto para arquivos pequenos (<= 4 MB)
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Envie um arquivo PDF ou imagem do Termo de Adoção." },
        { status: 400 }
      );
    }

    const mimeRaw = (file.type || "").toLowerCase();
    const mimeType = mimeRaw === "image/jpg" ? "image/jpeg" : mimeRaw;

    if (!ALLOWED_MIMES.has(mimeRaw)) {
      return NextResponse.json(
        {
          error:
            "Formato não suportado. Envie o Termo de Adoção em PDF, JPG, PNG ou WebP.",
        },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "O arquivo deve ter no máximo 10 MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString("base64");

    const [dados, uploadRes] = await Promise.all([
      extrairDadosTermoAdocao(base64, mimeType),
      isCloudinaryConfigured()
        ? uploadTermoAdocaoCloudinary({
            buffer,
            mimeType,
            fileName: file.name || "termo-adocao",
          }).catch((err) => ({
            url: null as string | null,
            erro:
              err instanceof Error
                ? err.message
                : "Não foi possível arquivar o anexo.",
          }))
        : Promise.resolve({
            url: null as string | null,
            erro: "Cloudinary não configurado.",
          }),
    ]);

    return NextResponse.json({
      dados,
      termo_url: uploadRes.url ?? null,
      aviso_upload: "erro" in uploadRes ? uploadRes.erro : null,
    });
  } catch (err) {
    console.error("[POST /api/admin/adocoes/ler-termo] Erro:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao ler o Termo de Adoção com IA.",
      },
      { status: 500 }
    );
  }
}
