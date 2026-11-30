import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  getAdminSessionCookieOptions,
  isAdminPasswordConfigured,
  verifyAdminPassword,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  if (!isAdminPasswordConfigured()) {
    return NextResponse.json(
      {
        error:
          "A variável de ambiente ADMIN_PASSWORD não está configurada no servidor.",
      },
      { status: 500 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      password?: string;
    } | null;

    const password = typeof body?.password === "string" ? body.password : "";

    if (!password) {
      return NextResponse.json(
        { error: "Informe a senha administrativa." },
        { status: 400 }
      );
    }

    if (!verifyAdminPassword(password)) {
      return NextResponse.json(
        { error: "Senha incorreta. Tente novamente." },
        { status: 401 }
      );
    }

    const token = createSessionToken();
    const response = NextResponse.json({ ok: true });
    const cookieOptions = getAdminSessionCookieOptions();

    response.cookies.set(cookieOptions.name, token, {
      httpOnly: cookieOptions.httpOnly,
      sameSite: cookieOptions.sameSite,
      secure: cookieOptions.secure,
      path: cookieOptions.path,
      maxAge: cookieOptions.maxAge,
    });

    return response;
  } catch (err) {
    console.error("[POST /api/admin/login] Erro:", err);
    return NextResponse.json(
      { error: "Erro ao iniciar sessão administrativa." },
      { status: 500 }
    );
  }
}
