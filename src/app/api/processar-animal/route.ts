import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { processarAnimalComIA } from "@/lib/gemini";

export const maxDuration = 60;

const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json(
      { error: "Sessão expirada ou não autorizada. Faça login novamente." },
      { status: 401 }
    );
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return NextResponse.json(
      {
        error:
          "A variável GEMINI_API_KEY não está configurada. Configure-a no .env.local para ativar o tratamento com IA.",
      },
      { status: 500 }
    );
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let imageBase64 = "";
    let mimeType = "image/jpeg";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Nenhuma foto foi enviada no formulário." },
          { status: 400 }
        );
      }

      if (!ALLOWED_MIMES.has(file.type)) {
        return NextResponse.json(
          { error: "Formato não suportado. Utilize JPG, PNG ou WebP." },
          { status: 400 }
        );
      }

      if (file.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "A imagem ultrapassa o limite de 10 MB." },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      imageBase64 = Buffer.from(arrayBuffer).toString("base64");
      mimeType = file.type;
    } else {
      const body = (await request.json().catch(() => null)) as {
        imageBase64?: string;
        mimeType?: string;
      } | null;

      if (!body?.imageBase64 || typeof body.imageBase64 !== "string") {
        return NextResponse.json(
          { error: "Imagem inválida ou ausente na requisição." },
          { status: 400 }
        );
      }

      imageBase64 = body.imageBase64.includes(",")
        ? body.imageBase64.split(",")[1] ?? ""
        : body.imageBase64;
      mimeType =
        typeof body.mimeType === "string" && ALLOWED_MIMES.has(body.mimeType)
          ? body.mimeType
          : "image/jpeg";

      const estimatedBytes = Math.ceil((imageBase64.length * 3) / 4);
      if (estimatedBytes > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "A imagem ultrapassa o limite de 10 MB." },
          { status: 400 }
        );
      }
    }

    if (!imageBase64) {
      return NextResponse.json(
        { error: "Conteúdo da imagem está vazio." },
        { status: 400 }
      );
    }

    const resultado = await processarAnimalComIA(imageBase64, mimeType);
    return NextResponse.json(resultado);
  } catch (err) {
    console.error("[POST /api/processar-animal] Erro:", err);
    const message =
      err instanceof Error
        ? err.message
        : "Não foi possível processar a imagem com o Gemini.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
