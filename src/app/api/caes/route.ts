import { NextRequest, NextResponse } from "next/server";
import {
  createSupabasePublicClient,
  isSupabasePublicConfigured,
  TABLE_CAES,
} from "@/lib/supabase";
import { ESPECIES_VALIDAS, obterEspecie, type EspecieAnimal } from "@/types/cao";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isSupabasePublicConfigured()) {
    return NextResponse.json({
      caes: [],
      configured: false,
    });
  }

  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const especieParam = searchParams.get("especie");

    const supabase = createSupabasePublicClient();
    let query = supabase
      .from(TABLE_CAES)
      .select("*")
      .order("created_at", { ascending: false });

    if (statusParam === "disponivel" || statusParam === "adotado") {
      query = query.eq("status", statusParam);
    }

    if (
      especieParam &&
      ESPECIES_VALIDAS.includes(especieParam as EspecieAnimal)
    ) {
      query = query.eq("especie", especieParam);
    }

    const { data, error } = await query;

    if (error) {
      console.error("[GET /api/caes] Erro Supabase:", error);
      return NextResponse.json(
        { error: "Não foi possível carregar os animais cadastrados." },
        { status: 500 }
      );
    }

    const normalizados = (data ?? []).map((item) => ({
      ...item,
      especie: obterEspecie(item.especie),
    }));

    return NextResponse.json({
      caes: normalizados,
      configured: true,
    });
  } catch (err) {
    console.error("[GET /api/caes] Erro inesperado:", err);
    return NextResponse.json(
      { error: "Erro interno ao consultar os animais." },
      { status: 500 }
    );
  }
}
