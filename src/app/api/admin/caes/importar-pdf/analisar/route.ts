import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { baixarArquivoTermoCloudinary } from "@/lib/cloudinary";
import { extrairEquinosDoPdf } from "@/lib/pdf-equinos";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
  TABLE_CAES,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
    let pdfBuffer: Buffer;

    if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => null)) as {
        pdf_url?: string;
        publicId?: string;
        resourceType?: "image" | "raw";
      } | null;

      const pdfUrl = (body?.pdf_url || "").trim();
      if (!pdfUrl || !isSafeCloudinaryUrl(pdfUrl)) {
        return NextResponse.json(
          { error: "URL do catálogo PDF inválida." },
          { status: 400 }
        );
      }

      const downloaded = await baixarArquivoTermoCloudinary({
        url: pdfUrl,
        publicId: body?.publicId,
        resourceType: body?.resourceType || "raw",
      });
      pdfBuffer = downloaded.buffer;
    } else {
      const formData = await request.formData();
      const file = formData.get("file");

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Selecione um arquivo PDF do Catálogo de Equinos." },
          { status: 400 }
        );
      }

      if (
        file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")
      ) {
        return NextResponse.json(
          { error: "Envie um arquivo no formato PDF (.pdf)." },
          { status: 400 }
        );
      }

      if (file.size === 0 || file.size > 10 * 1024 * 1024) {
        return NextResponse.json(
          { error: "O PDF deve ter no máximo 10 MB." },
          { status: 400 }
        );
      }

      pdfBuffer = Buffer.from(await file.arrayBuffer());
    }

    const analise = extrairEquinosDoPdf(pdfBuffer);

    // Verifica microchips já cadastrados em public.caes para evitar duplicação
    const microchipsExistentes = new Set<string>();
    if (isSupabaseAdminConfigured()) {
      const supabase = createSupabaseAdminClient();
      const { data } = await supabase
        .from(TABLE_CAES)
        .select("historia")
        .eq("especie", "Equino");

      const historias = ((data as { historia?: string }[] | null) ?? [])
        .map((r) => r.historia || "")
        .join("\n");

      for (const animal of analise.animais) {
        if (animal.microchip && historias.includes(animal.microchip)) {
          microchipsExistentes.add(animal.microchip);
        }
      }
    }

    let jaCadastrados = 0;
    const animaisMarcados = analise.animais.map((animal) => {
      const existe = Boolean(
        animal.microchip && microchipsExistentes.has(animal.microchip)
      );
      if (existe) jaCadastrados += 1;
      return {
        ...animal,
        ja_cadastrado: existe,
      };
    });

    return NextResponse.json({
      ...analise,
      animais: animaisMarcados,
      ja_cadastrados: jaCadastrados,
    });
  } catch (err) {
    console.error("[POST /api/admin/caes/importar-pdf/analisar] Erro:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao ler o PDF do Catálogo de Equinos.",
      },
      { status: 400 }
    );
  }
}
