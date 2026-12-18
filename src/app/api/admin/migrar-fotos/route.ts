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
  TABLE_CAES,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface MigrarRequestBody {
  limit?: number;
  idsIgnorados?: string[];
}

function inferirMimeType(contentType: string | null, url: string): string {
  const ct = (contentType || "").split(";")[0].trim().toLowerCase();
  if (ct === "image/jpeg" || ct === "image/png" || ct === "image/webp") {
    return ct;
  }
  const lower = url.toLowerCase();
  if (lower.includes(".png")) return "image/png";
  if (lower.includes(".webp")) return "image/webp";
  return "image/jpeg";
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

  if (!isCloudinaryConfigured()) {
    return NextResponse.json(
      {
        error:
          "Cloudinary não configurado. Verifique CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY e CLOUDINARY_API_SECRET na Vercel.",
      },
      { status: 500 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as MigrarRequestBody;
    const limit = Math.min(Math.max(Number(body.limit) || 4, 1), 8);
    const idsIgnorados = new Set(
      Array.isArray(body.idsIgnorados)
        ? body.idsIgnorados.filter((id): id is string => typeof id === "string")
        : []
    );

    const supabase = createSupabaseAdminClient();
    const { data: todos, error: selectError } = await supabase
      .from(TABLE_CAES)
      .select("id, nome, foto_url")
      .not("foto_url", "is", null)
      .order("created_at", { ascending: true });

    if (selectError) {
      return NextResponse.json(
        { error: `Erro ao consultar animais: ${selectError.message}` },
        { status: 500 }
      );
    }

    const pendentes = (todos ?? []).filter((item) => {
      const url = (item.foto_url || "").trim();
      if (!url) return false;
      if (url.includes("cloudinary.com")) return false;
      if (idsIgnorados.has(item.id)) return false;
      return true;
    });

    const lote = pendentes.slice(0, limit);
    const atualizados: Array<{ id: string; foto_url: string }> = [];
    const falhas: Array<{ id: string; nome: string; erro: string }> = [];

    await Promise.all(
      lote.map(async (cao) => {
        const nomeLabel = cao.nome?.trim() || "Sem nome";
        try {
          const response = await fetch(cao.foto_url, {
            cache: "no-store",
            headers: {
              Accept: "image/*,*/*;q=0.8",
            },
          });

          if (!response.ok) {
            throw new Error(
              `Servidor antigo retornou HTTP ${response.status} ao baixar a imagem`
            );
          }

          const contentType = response.headers.get("content-type");
          if (contentType && contentType.includes("application/json")) {
            throw new Error(
              "O Supabase antigo retornou JSON em vez de imagem (pode ainda estar destravando o Storage)."
            );
          }

          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          if (buffer.byteLength < 100) {
            throw new Error("Arquivo de imagem vazio ou inválido.");
          }

          const mimeType = inferirMimeType(contentType, cao.foto_url);
          const cloudRes = await uploadFotoParaCloudinary({
            buffer,
            mimeType,
          });

          const { error: updateError } = await supabase
            .from(TABLE_CAES)
            .update({ foto_url: cloudRes.url })
            .eq("id", cao.id);

          if (updateError) {
            throw new Error(
              `Erro ao salvar nova URL no banco: ${updateError.message}`
            );
          }

          atualizados.push({ id: cao.id, foto_url: cloudRes.url });
        } catch (err) {
          falhas.push({
            id: cao.id,
            nome: nomeLabel,
            erro: err instanceof Error ? err.message : "Erro desconhecido",
          });
        }
      })
    );

    if (atualizados.length > 0) {
      revalidatePath("/");
    }

    const restantes = Math.max(0, pendentes.length - lote.length);

    return NextResponse.json({
      migrados: atualizados.length,
      atualizados,
      falhas,
      restantes,
    });
  } catch (err) {
    console.error("[POST /api/admin/migrar-fotos] Erro:", err);
    return NextResponse.json(
      { error: "Erro interno ao migrar fotos." },
      { status: 500 }
    );
  }
}
