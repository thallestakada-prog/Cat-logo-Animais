import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  isCloudinaryConfigured,
  uploadFotoParaCloudinary,
} from "@/lib/cloudinary";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
  STORAGE_BUCKET,
  TABLE_CAES,
} from "@/lib/supabase";
import {
  calcularPortePorPeso,
  obterEspecie,
  PORTES_VALIDOS,
  SEXOS_VALIDOS,
  type PorteCao,
  type SexoCao,
} from "@/types/cao";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface ImportarEquinoPayload {
  nome?: string | null;
  sexo?: string;
  idade?: string;
  peso_aproximado?: number | string;
  porte?: string;
  localizacao?: string;
  historia?: string;
  microchip?: string | null;
  foto_base64?: string;
  foto_mime_type?: string;
}

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Supabase administrativo não configurado." },
      { status: 500 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as
      | ImportarEquinoPayload
      | null;
    if (!body) {
      return NextResponse.json(
        { error: "Dados do equino inválidos." },
        { status: 400 }
      );
    }

    const nome = body.nome?.trim() ? body.nome.trim() : null;
    const sexo: SexoCao = SEXOS_VALIDOS.includes(body.sexo as SexoCao)
      ? (body.sexo as SexoCao)
      : "Macho";
    const idade = (body.idade || "").trim() || "Adulto";
    const peso = Number(body.peso_aproximado);
    const pesoValido =
      Number.isFinite(peso) && peso > 0 && peso <= 1500
        ? Math.round(peso * 10) / 10
        : 350;
    const porte: PorteCao = PORTES_VALIDOS.includes(body.porte as PorteCao)
      ? (body.porte as PorteCao)
      : calcularPortePorPeso(pesoValido, "Equino");
    const localizacao = (body.localizacao || "").trim() || "CMTU Londrina";
    const historia =
      (body.historia || "").trim() ||
      "Equino disponível para adoção responsável pela Diretoria de Bem-Estar Animal da CMTU Londrina.";
    const microchip = (body.microchip || "").trim() || null;

    if (!body.foto_base64) {
      return NextResponse.json(
        { error: "Este equino não possui foto extraída do PDF." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    // Evita duplicação pelo número do microchip
    if (microchip) {
      const { data: existentes } = await supabase
        .from(TABLE_CAES)
        .select("id")
        .eq("especie", "Equino")
        .ilike("historia", `%${microchip}%`)
        .limit(1);

      if (existentes && existentes.length > 0) {
        return NextResponse.json({
          ignorado_existente: true,
          cao: null,
        });
      }
    }

    const imageBuffer = Buffer.from(body.foto_base64, "base64");
    const mimeType = body.foto_mime_type || "image/jpeg";
    if (imageBuffer.byteLength === 0) {
      return NextResponse.json(
        { error: "A imagem extraída do PDF está vazia." },
        { status: 400 }
      );
    }

    // Envia foto para Cloudinary (prioritário) com fallback para Supabase Storage
    let fotoUrl: string | null = null;
    if (isCloudinaryConfigured()) {
      try {
        const cloudRes = await uploadFotoParaCloudinary({
          buffer: imageBuffer,
          mimeType,
        });
        fotoUrl = cloudRes.url;
      } catch (cloudErr) {
        console.warn(
          "[POST /api/admin/caes/importar-pdf] Fallback para Supabase Storage:",
          cloudErr
        );
      }
    }

    if (!fotoUrl) {
      const filePath = `equinos/equino-${Date.now()}-${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, imageBuffer, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(
          `Erro ao salvar foto do equino: ${uploadError.message}`
        );
      }

      const { data: pubData } = supabase.storage
        .from(STORAGE_BUCKET)
        .getPublicUrl(filePath);
      fotoUrl = pubData.publicUrl;
    }

    const { data: inserted, error: insertError } = await supabase
      .from(TABLE_CAES)
      .insert({
        especie: "Equino",
        nome,
        sexo,
        idade,
        peso_aproximado: pesoValido,
        porte,
        localizacao,
        historia,
        foto_url: fotoUrl,
        status: "disponivel",
      })
      .select("*")
      .single();

    if (insertError) {
      if (insertError.message?.includes("caes_especie_check")) {
        return NextResponse.json(
          {
            error:
              'O banco de dados ainda não aceita a espécie "Equino". Execute primeiro o comando SQL de liberação no Supabase e tente novamente.',
          },
          { status: 400 }
        );
      }
      throw new Error(`Erro ao salvar equino no banco: ${insertError.message}`);
    }

    revalidatePath("/");

    return NextResponse.json(
      {
        ignorado_existente: false,
        cao: { ...inserted, especie: obterEspecie(inserted.especie) },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/admin/caes/importar-pdf] Erro:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao importar equino do PDF.",
      },
      { status: 500 }
    );
  }
}
