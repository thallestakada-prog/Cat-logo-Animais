import { ShowcaseClient } from "@/components/ShowcaseClient";
import {
  createSupabasePublicClient,
  isSupabasePublicConfigured,
  TABLE_CAES,
} from "@/lib/supabase";
import { obterEspecie, type Cao } from "@/types/cao";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabasePublicConfigured();
  let caes: Cao[] = [];
  let initialError: string | null = null;

  if (configured) {
    try {
      const supabase = createSupabasePublicClient();
      const { data, error } = await supabase
        .from(TABLE_CAES)
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("[HomePage] Erro Supabase:", error);
        initialError =
          "Não foi possível consultar a tabela 'caes' no Supabase. Verifique se o schema.sql foi executado.";
      } else {
        caes = ((data as Cao[]) ?? []).map((item) => ({
          ...item,
          especie: obterEspecie(item.especie),
        }));
      }
    } catch (err) {
      console.error("[HomePage] Erro inesperado:", err);
      initialError = "Erro ao conectar ao banco de dados.";
    }
  }

  return (
    <ShowcaseClient
      initialCaes={caes}
      supabaseConfigured={configured}
      initialError={initialError}
      whatsappNumber={process.env.NEXT_PUBLIC_WHATSAPP_NUMBER}
    />
  );
}
