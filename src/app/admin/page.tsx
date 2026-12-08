import type { Metadata } from "next";
import { AdminLogin } from "@/components/AdminLogin";
import { AdminPanel } from "@/components/AdminPanel";
import { isAdminAuthenticated, isAdminPasswordConfigured } from "@/lib/auth";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
  TABLE_CAES,
} from "@/lib/supabase";
import { obterEspecie, type Cao } from "@/types/cao";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Painel Administrativo — CMTU Londrina | Adoção de Cães e Gatos",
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
      const { data, error } = await supabase
        .from(TABLE_CAES)
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("[AdminPage] Erro Supabase:", error);
        initialError =
          "Não foi possível consultar a tabela 'caes'. Verifique se o script schema.sql já foi executado no Supabase.";
      } else {
        caes = ((data as Cao[]) ?? []).map((item) => ({
          ...item,
          especie: obterEspecie(item.especie),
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
