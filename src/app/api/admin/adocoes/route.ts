import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
  TABLE_ADOCOES,
  TABLE_CAES,
} from "@/lib/supabase";
import {
  ADOCAO_HOSPITAL_NOME,
  obterEspecie,
  somenteDigitos,
  validarCpf,
  type AdocaoRegistro,
} from "@/types/cao";

export const dynamic = "force-dynamic";

interface SaveAdocaoBody {
  cao_id?: string;
  adocao_hospital?: boolean;
  data_adocao?: string;
  adotante_nome?: string;
  adotante_cpf?: string;
  adotante_rg?: string | null;
  adotante_telefone?: string;
  adotante_email?: string | null;
  adotante_endereco?: string;
  adotante_bairro?: string | null;
  adotante_cidade?: string;
  local_adocao?: string | null;
  observacoes?: string | null;
  termo_url?: string | null;
}

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ adocoes: [], configured: false });
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from(TABLE_ADOCOES)
      .select("*")
      .order("data_adocao", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        {
          error:
            error.code === "42P01"
              ? "Tabela 'adocoes' ainda não foi criada no Supabase. Execute o SQL de criação da tabela adocoes."
              : `Erro ao consultar adoções: ${error.message}`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      adocoes: (data as AdocaoRegistro[] | null) ?? [],
      configured: true,
    });
  } catch (err) {
    console.error("[GET /api/admin/adocoes] Erro:", err);
    return NextResponse.json(
      { error: "Erro interno ao listar registros de adoção." },
      { status: 500 }
    );
  }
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
    const body = (await request.json().catch(() => null)) as SaveAdocaoBody | null;
    if (!body) {
      return NextResponse.json(
        { error: "Dados do formulário inválidos." },
        { status: 400 }
      );
    }

    const caoId = (body.cao_id || "").trim();
    const adocaoHospital = Boolean(body.adocao_hospital);
    const dataAdocao =
      (body.data_adocao || "").trim() || new Date().toISOString().slice(0, 10);
    const adotanteNome = adocaoHospital
      ? ADOCAO_HOSPITAL_NOME
      : (body.adotante_nome || "").trim();
    const cpfDigits = adocaoHospital ? "" : somenteDigitos(body.adotante_cpf || "");
    const adotanteRg = adocaoHospital
      ? null
      : (body.adotante_rg || "").trim() || null;
    const adotanteTelefone = adocaoHospital
      ? ""
      : (body.adotante_telefone || "").trim();
    const adotanteEmail = adocaoHospital
      ? null
      : (body.adotante_email || "").trim().toLowerCase() || null;
    const adotanteEndereco = adocaoHospital
      ? ""
      : (body.adotante_endereco || "").trim();
    const adotanteBairro = adocaoHospital
      ? null
      : (body.adotante_bairro || "").trim() || null;
    const adotanteCidade = (body.adotante_cidade || "").trim() || "Londrina - PR";
    const localAdocao =
      (body.local_adocao || "").trim() ||
      (adocaoHospital ? "Hospital Veterinário" : null);
    const observacoes = (body.observacoes || "").trim() || null;
    const termoUrl = (body.termo_url || "").trim() || null;

    if (!caoId) {
      return NextResponse.json(
        { error: "Animal não identificado." },
        { status: 400 }
      );
    }

    if (!adocaoHospital) {
      if (adotanteNome.length < 3) {
        return NextResponse.json(
          { error: "Informe o nome completo do adotante (mínimo 3 caracteres)." },
          { status: 400 }
        );
      }
      if (!validarCpf(cpfDigits)) {
        return NextResponse.json(
          { error: "CPF do adotante inválido. Verifique os 11 dígitos." },
          { status: 400 }
        );
      }
      if (somenteDigitos(adotanteTelefone).length < 10) {
        return NextResponse.json(
          { error: "Informe um telefone / WhatsApp válido com DDD." },
          { status: 400 }
        );
      }
      if (adotanteEndereco.length < 4) {
        return NextResponse.json(
          { error: "Informe o endereço completo do adotante." },
          { status: 400 }
        );
      }
    }

    const supabase = createSupabaseAdminClient();

    const basePayload = {
      cao_id: caoId,
      data_adocao: dataAdocao,
      adotante_nome: adotanteNome,
      adotante_cpf: cpfDigits,
      adotante_rg: adotanteRg,
      adotante_telefone: adotanteTelefone,
      adotante_email: adotanteEmail,
      adotante_endereco: adotanteEndereco,
      adotante_bairro: adotanteBairro,
      adotante_cidade: adotanteCidade,
      local_adocao: localAdocao,
      observacoes,
      updated_at: new Date().toISOString(),
    };

    let { data: adocaoData, error: adocaoError } = await supabase
      .from(TABLE_ADOCOES)
      .upsert(
        { ...basePayload, termo_url: termoUrl },
        { onConflict: "cao_id" }
      )
      .select("*")
      .single();

    // Fallback se a coluna termo_url ainda não tiver sido criada no Supabase
    if (
      adocaoError &&
      adocaoError.message?.toLowerCase().includes("termo_url")
    ) {
      const retry = await supabase
        .from(TABLE_ADOCOES)
        .upsert(basePayload, { onConflict: "cao_id" })
        .select("*")
        .single();
      adocaoData = retry.data;
      adocaoError = retry.error;
    }

    if (adocaoError) {
      console.error("[POST /api/admin/adocoes] Erro upsert:", adocaoError);
      return NextResponse.json(
        {
          error:
            adocaoError.code === "42P01"
              ? "Tabela 'adocoes' ainda não foi criada no Supabase. Rode o SQL no SQL Editor para habilitar o cadastro de adotantes."
              : `Erro ao salvar dados do adotante: ${adocaoError.message}`,
        },
        { status: 500 }
      );
    }

    const { data: caoAtualizado, error: caoError } = await supabase
      .from(TABLE_CAES)
      .update({ status: "adotado" })
      .eq("id", caoId)
      .select("*")
      .single();

    if (caoError) {
      console.error("[POST /api/admin/adocoes] Erro status cao:", caoError);
      return NextResponse.json(
        { error: `Dados do adotante salvos, mas falhou ao atualizar status do animal: ${caoError.message}` },
        { status: 500 }
      );
    }

    revalidatePath("/");

    return NextResponse.json({
      adocao: adocaoData as AdocaoRegistro,
      cao: {
        ...caoAtualizado,
        especie: obterEspecie(caoAtualizado.especie),
        adocao: adocaoData as AdocaoRegistro,
      },
    });
  } catch (err) {
    console.error("[POST /api/admin/adocoes] Erro inesperado:", err);
    return NextResponse.json(
      { error: "Erro interno ao registrar adoção." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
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
    const { searchParams } = new URL(request.url);
    const caoId = (searchParams.get("cao_id") || "").trim();
    if (!caoId) {
      return NextResponse.json(
        { error: "Parâmetro cao_id obrigatório." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    await supabase.from(TABLE_ADOCOES).delete().eq("cao_id", caoId);

    const { data: caoAtualizado, error: caoError } = await supabase
      .from(TABLE_CAES)
      .update({ status: "disponivel" })
      .eq("id", caoId)
      .select("*")
      .single();

    if (caoError) {
      return NextResponse.json(
        { error: `Erro ao reverter status: ${caoError.message}` },
        { status: 500 }
      );
    }

    revalidatePath("/");

    return NextResponse.json({
      cao: {
        ...caoAtualizado,
        especie: obterEspecie(caoAtualizado.especie),
        adocao: null,
      },
    });
  } catch (err) {
    console.error("[DELETE /api/admin/adocoes] Erro:", err);
    return NextResponse.json(
      { error: "Erro interno ao remover registro de adoção." },
      { status: 500 }
    );
  }
}
