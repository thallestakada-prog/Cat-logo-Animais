import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { baixarArquivoTermoCloudinary } from "@/lib/cloudinary";

export const dynamic = "force-dynamic";

function isSafeCloudinaryUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com"
    );
  } catch {
    return false;
  }
}

/**
 * Proxy autenticado para abrir Termos de Adoção arquivados no Cloudinary (incluindo PDFs
 * que ficam bloqueados com HTTP 401 no CDN público padrão de contas gratuitas do Cloudinary).
 */
export async function GET(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const url = (request.nextUrl.searchParams.get("url") || "").trim();
  if (!url || !isSafeCloudinaryUrl(url)) {
    return NextResponse.json(
      { error: "URL do Termo de Adoção inválida." },
      { status: 400 }
    );
  }

  try {
    const { buffer, contentType } = await baixarArquivoTermoCloudinary({ url });
    const isPdf =
      contentType.toLowerCase().includes("pdf") ||
      url.toLowerCase().endsWith(".pdf");

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": isPdf ? "application/pdf" : contentType,
        "Content-Disposition": `inline; filename="termo-adocao.${isPdf ? "pdf" : "jpg"}"`,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    console.error("[GET /api/admin/adocoes/termo] Erro:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Não foi possível abrir o Termo de Adoção arquivado.",
      },
      { status: 502 }
    );
  }
}
