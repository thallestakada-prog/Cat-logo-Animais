import type { Metadata } from "next";
import { AdminLogin } from "@/components/AdminLogin";
import { AdminPanel } from "@/components/AdminPanel";
import { isAdminAuthenticated, isAdminPasswordConfigured } from "@/lib/auth";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
  TABLE_ADOCOES,
  TABLE_CAES,
} from "@/lib/supabase";
import { obterEspecie, type AdocaoRegistro, type Cao } from "@/types/cao";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Painel Administrativo — CMTU Londrina | Adoção de Cães, Gatos e Equinos",
  description:
    "Cadastro inteligente de cães e gatos com tratamento de imagens por IA e gerenciamento da vitrine de adoção da CMTU Londrina.",
};

export default async function AdminPage() {
  const authenticated = await isAdminAuthenticated();

  if (!authenticated) {
    return <AdminLogin passwordConfigured={isAdminPasswordConfigured()} />;
  }

  const supabaseConfigured = isSupabaseAdminConfigured();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());

  let caes: Cao[] = [];
  let initialError: string | null = null;

  if (supabaseConfigured) {
    try {
      const supabase = createSupabaseAdminClient();
      const [caesRes, adocoesRes] = await Promise.all([
        supabase
          .from(TABLE_CAES)
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from(TABLE_ADOCOES).select("*"),
      ]);

      if (caesRes.error) {
        console.error("[AdminPage] Erro Supabase:", caesRes.error);
        initialError =
          "Não foi possível consultar a tabela 'caes'. Verifique se o script schema.sql já foi executado no Supabase.";
      } else {
        const mapaAdocoes = new Map<string, AdocaoRegistro>();
        if (!adocoesRes.error && Array.isArray(adocoesRes.data)) {
          for (const reg of adocoesRes.data as AdocaoRegistro[]) {
            mapaAdocoes.set(reg.cao_id, reg);
          }
        }

        caes = ((caesRes.data as Cao[]) ?? []).map((item) => ({
          ...item,
          especie: obterEspecie(item.especie),
          adocao: mapaAdocoes.get(item.id) ?? null,
        }));
      }
    } catch (err) {
      console.error("[AdminPage] Erro inesperado:", err);
      initialError = "Erro ao conectar ao Supabase.";
    }
  }

  return (
    <AdminPanel
      initialCaes={caes}
      supabaseConfigured={supabaseConfigured}
      geminiConfigured={geminiConfigured}
      initialError={initialError}
    />
  );
}
