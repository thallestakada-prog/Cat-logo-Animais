import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { refinarHistoriaComIA } from "@/lib/gemini";

export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json(
      { error: "Sessão expirada ou não autorizada." },
      { status: 401 }
    );
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return NextResponse.json(
      { error: "A variável GEMINI_API_KEY não está configurada no servidor." },
      { status: 500 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      rascunho?: string;
      especie?: string;
      nome?: string;
      sexo?: string;
      idade?: string;
      porte?: string;
      localizacao?: string;
    } | null;

    const rascunho = body?.rascunho?.trim() ?? "";
    if (rascunho.length < 8) {
      return NextResponse.json(
        {
          error:
            "Escreva ao menos alguns tópicos ou palavras sobre o animal antes de refinar com a IA.",
        },
        { status: 400 }
      );
    }

    const historia = await refinarHistoriaComIA({
      rascunho,
      especie: body?.especie,
      nome: body?.nome,
      sexo: body?.sexo,
      idade: body?.idade,
      porte: body?.porte,
      localizacao: body?.localizacao,
    });

    return NextResponse.json({ historia });
  } catch (err) {
    console.error("[POST /api/refinar-historia] Erro:", err);
    const message =
      err instanceof Error
        ? err.message
        : "Não foi possível refinar a história com a IA.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
