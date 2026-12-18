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

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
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

    // Roda leitura por IA (Gemini) e arquivamento no Cloudinary em paralelo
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
