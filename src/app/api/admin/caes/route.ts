import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  isCloudinaryConfigured,
  removerFotoCloudinary,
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
  ESPECIES_VALIDAS,
  obterEspecie,
  PORTES_VALIDOS,
  SEXOS_VALIDOS,
  type EspecieAnimal,
  type PorteCao,
  type SexoCao,
} from "@/types/cao";

export const dynamic = "force-dynamic";

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ caes: [], configured: false });
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from(TABLE_CAES)
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[GET /api/admin/caes] Erro Supabase:", error);
      return NextResponse.json(
        { error: "Erro ao buscar animais cadastrados." },
        { status: 500 }
      );
    }

    const normalizados = (data ?? []).map((item) => ({
      ...item,
      especie: obterEspecie(item.especie),
    }));

    return NextResponse.json({ caes: normalizados, configured: true });
  } catch (err) {
    console.error("[GET /api/admin/caes] Erro:", err);
    return NextResponse.json(
      { error: "Erro interno ao listar animais." },
      { status: 500 }
    );
  }
}

interface CreateCaoBody {
  especie?: string;
  nome?: string | null;
  sexo?: string;
  idade?: string;
  peso_aproximado?: number | string;
  porte?: string;
  localizacao?: string;
  historia?: string;
  fotoBase64?: string;
  fotoMimeType?: string;
}

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase administrativo não configurado. Verifique NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.",
      },
      { status: 500 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as CreateCaoBody | null;
    if (!body) {
      return NextResponse.json(
        { error: "Corpo da requisição inválido." },
        { status: 400 }
      );
    }

    const especie: EspecieAnimal =
      body.especie && ESPECIES_VALIDAS.includes(body.especie as EspecieAnimal)
        ? (body.especie as EspecieAnimal)
        : "Cachorro";

    const nomeLimpo = body.nome?.trim() ? body.nome.trim() : null;
    const sexo = body.sexo as SexoCao;
    const idade = body.idade?.trim() ?? "";
    const peso = Number(body.peso_aproximado);
    const localizacao = body.localizacao?.trim() ?? "";
    const historia = body.historia?.trim() ?? "";
    const fotoBase64Raw = body.fotoBase64 ?? "";
    const fotoMimeType =
      body.fotoMimeType && MIME_TO_EXT[body.fotoMimeType]
        ? body.fotoMimeType
        : "image/png";

    if (!SEXOS_VALIDOS.includes(sexo)) {
      return NextResponse.json(
        { error: "Selecione o sexo do animal (Macho ou Fêmea)." },
        { status: 400 }
      );
    }

    if (!idade) {
      return NextResponse.json(
        { error: "Informe a idade aproximada do animal." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(peso) || peso <= 0 || peso > 1500) {
      return NextResponse.json(
        { error: "Informe um peso aproximado válido em kg." },
        { status: 400 }
      );
    }

    const porte: PorteCao =
      body.porte && PORTES_VALIDOS.includes(body.porte as PorteCao)
        ? (body.porte as PorteCao)
        : calcularPortePorPeso(peso, especie);

    if (!localizacao) {
      return NextResponse.json(
        { error: "Informe o local onde o animal se encontra." },
        { status: 400 }
      );
    }

    if (!historia) {
      return NextResponse.json(
        { error: "Escreva a história do animal antes de publicar." },
        { status: 400 }
      );
    }

    const base64Clean = fotoBase64Raw.includes(",")
      ? fotoBase64Raw.split(",")[1] ?? ""
      : fotoBase64Raw;

    if (!base64Clean) {
      return NextResponse.json(
        { error: "A fotografia é obrigatória para publicar." },
        { status: 400 }
      );
    }

    const imageBuffer = Buffer.from(base64Clean, "base64");
    if (imageBuffer.byteLength === 0) {
      return NextResponse.json(
        { error: "Arquivo de imagem inválido ou corrompido." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    let fotoUrl = "";
    let uploadedSupabasePath: string | null = null;
    let uploadedCloudinaryPublicId: string | null = null;

    if (isCloudinaryConfigured()) {
      const cloudRes = await uploadFotoParaCloudinary({
        buffer: imageBuffer,
        mimeType: fotoMimeType,
      });
      fotoUrl = cloudRes.url;
      uploadedCloudinaryPublicId = cloudRes.publicId;
    } else {
      const ext = MIME_TO_EXT[fotoMimeType] ?? "png";
      const filePath = `caes/${Date.now()}-${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, imageBuffer, {
          contentType: fotoMimeType,
          upsert: false,
          cacheControl: "31536000",
        });

      if (uploadError) {
        console.error("[POST /api/admin/caes] Erro upload storage:", uploadError);
        return NextResponse.json(
          {
            error: `Erro ao enviar foto para o bucket '${STORAGE_BUCKET}': ${uploadError.message}`,
          },
          { status: 500 }
        );
      }

      const { data: publicUrlData } = supabase.storage
        .from(STORAGE_BUCKET)
        .getPublicUrl(filePath);

      fotoUrl = publicUrlData.publicUrl;
      uploadedSupabasePath = filePath;
    }

    const { data: inserted, error: insertError } = await supabase
      .from(TABLE_CAES)
      .insert({
        especie,
        nome: nomeLimpo,
        sexo,
        idade,
        peso_aproximado: Math.round(peso * 10) / 10,
        porte,
        localizacao,
        historia,
        foto_url: fotoUrl,
        status: "disponivel",
      })
      .select("*")
      .single();

    if (insertError) {
      console.error("[POST /api/admin/caes] Erro insert DB:", insertError);
      if (uploadedCloudinaryPublicId) {
        await removerFotoCloudinary(uploadedCloudinaryPublicId);
      }
      if (uploadedSupabasePath) {
        await supabase.storage.from(STORAGE_BUCKET).remove([uploadedSupabasePath]);
      }
      return NextResponse.json(
        { error: `Erro ao salvar registro no banco: ${insertError.message}` },
        { status: 500 }
      );
    }

    revalidatePath("/");

    return NextResponse.json(
      { cao: { ...inserted, especie: obterEspecie(inserted.especie) } },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/admin/caes] Erro inesperado:", err);
    return NextResponse.json(
      { error: "Erro interno ao cadastrar o animal." },
      { status: 500 }
    );
  }
}
