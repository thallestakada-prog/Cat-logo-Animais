import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  gerarAssinaturaUploadTermo,
  isCloudinaryConfigured,
} from "@/lib/cloudinary";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  if (!isCloudinaryConfigured()) {
    return NextResponse.json({ configured: false });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      mimeType?: string;
    };
    const mimeType = (body.mimeType || "application/pdf").trim().toLowerCase();
    const signed = gerarAssinaturaUploadTermo({ mimeType });
    return NextResponse.json({ configured: true, ...signed });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao preparar upload do termo.",
      },
      { status: 500 }
    );
  }
}
