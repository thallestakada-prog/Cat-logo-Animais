import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  extrairPublicIdCloudinary,
  removerFotoCloudinary,
} from "@/lib/cloudinary";
import {
  createSupabaseAdminClient,
  extractStoragePathFromPublicUrl,
  isSupabaseAdminConfigured,
  STORAGE_BUCKET,
  TABLE_CAES,
} from "@/lib/supabase";
import {
  ESPECIES_VALIDAS,
  obterEspecie,
  PORTES_VALIDOS,
  SEXOS_VALIDOS,
  STATUS_VALIDOS,
  type EspecieAnimal,
  type PorteCao,
  type SexoCao,
  type StatusCao,
} from "@/types/cao";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface PatchCaoBody {
  especie?: string;
  nome?: string | null;
  sexo?: string;
  idade?: string;
  peso_aproximado?: number | string;
  porte?: string;
  localizacao?: string;
  historia?: string;
  status?: string;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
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
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json(
        { error: "Identificador do animal inválido." },
        { status: 400 }
      );
    }

    const body = (await request.json().catch(() => null)) as PatchCaoBody | null;
    if (!body) {
      return NextResponse.json(
        { error: "Dados de atualização inválidos." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};

    if (body.especie !== undefined) {
      if (!ESPECIES_VALIDAS.includes(body.especie as EspecieAnimal)) {
        return NextResponse.json(
          { error: "Espécie inválida. Use Cachorro ou Gato." },
          { status: 400 }
        );
      }
      updates.especie = body.especie;
    }

    if ("nome" in body) {
      updates.nome = body.nome?.trim() ? body.nome.trim() : null;
    }

    if (body.sexo !== undefined) {
      if (!SEXOS_VALIDOS.includes(body.sexo as SexoCao)) {
        return NextResponse.json({ error: "Sexo inválido." }, { status: 400 });
      }
      updates.sexo = body.sexo;
    }

    if (body.idade !== undefined) {
      const idade = body.idade.trim();
      if (!idade) {
        return NextResponse.json(
          { error: "A idade não pode ficar vazia." },
          { status: 400 }
        );
      }
      updates.idade = idade;
    }

    if (body.peso_aproximado !== undefined) {
      const peso = Number(body.peso_aproximado);
      if (!Number.isFinite(peso) || peso <= 0 || peso > 150) {
        return NextResponse.json(
          { error: "Peso aproximado inválido." },
          { status: 400 }
        );
      }
      updates.peso_aproximado = Math.round(peso * 10) / 10;
    }

    if (body.porte !== undefined) {
      if (!PORTES_VALIDOS.includes(body.porte as PorteCao)) {
        return NextResponse.json({ error: "Porte inválido." }, { status: 400 });
      }
      updates.porte = body.porte;
    }

    if (body.localizacao !== undefined) {
      const localizacao = body.localizacao.trim();
      if (!localizacao) {
        return NextResponse.json(
          { error: "O local não pode ficar vazio." },
          { status: 400 }
        );
      }
      updates.localizacao = localizacao;
    }

    if (body.historia !== undefined) {
      const historia = body.historia.trim();
      if (!historia) {
        return NextResponse.json(
          { error: "A história não pode ficar vazia." },
          { status: 400 }
        );
      }
      updates.historia = historia;
    }

    if (body.status !== undefined) {
      if (!STATUS_VALIDOS.includes(body.status as StatusCao)) {
        return NextResponse.json(
          { error: "Status inválido." },
          { status: 400 }
        );
      }
      updates.status = body.status;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "Nenhum campo válido enviado para atualização." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from(TABLE_CAES)
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      console.error("[PATCH /api/admin/caes/[id]] Erro Supabase:", error);
      return NextResponse.json(
        { error: `Erro ao atualizar cadastro: ${error.message}` },
        { status: 500 }
      );
    }

    revalidatePath("/");

    return NextResponse.json({
      cao: { ...data, especie: obterEspecie(data.especie) },
    });
  } catch (err) {
    console.error("[PATCH /api/admin/caes/[id]] Erro:", err);
    return NextResponse.json(
      { error: "Erro interno ao atualizar o cadastro." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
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
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json(
        { error: "Identificador do animal inválido." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    const { data: existing } = await supabase
      .from(TABLE_CAES)
      .select("foto_url")
      .eq("id", id)
      .maybeSingle();

    const { error: deleteError } = await supabase
      .from(TABLE_CAES)
      .delete()
      .eq("id", id);

    if (deleteError) {
      console.error("[DELETE /api/admin/caes/[id]] Erro Supabase:", deleteError);
      return NextResponse.json(
        { error: `Erro ao excluir registro: ${deleteError.message}` },
        { status: 500 }
      );
    }

    if (existing?.foto_url) {
      const cloudinaryPublicId = extrairPublicIdCloudinary(existing.foto_url);
      if (cloudinaryPublicId) {
        await removerFotoCloudinary(cloudinaryPublicId);
      } else {
        const storagePath = extractStoragePathFromPublicUrl(existing.foto_url);
        if (storagePath) {
          await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
        }
      }
    }

    revalidatePath("/");

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/admin/caes/[id]] Erro:", err);
    return NextResponse.json(
      { error: "Erro interno ao excluir o registro." },
      { status: 500 }
    );
  }
}
