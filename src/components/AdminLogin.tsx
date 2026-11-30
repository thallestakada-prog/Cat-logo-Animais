"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";

interface AdminLoginProps {
  passwordConfigured: boolean;
}

export function AdminLogin({ passwordConfigured }: AdminLoginProps) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok) {
        setError(data.error || "Senha incorreta.");
        return;
      }

      router.refresh();
    } catch {
      setError("Erro de conexão ao autenticar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="cmtu-topbar">
        <div className="container cmtu-topbar-inner">
          <span className="cmtu-topbar-org">
            Companhia Municipal de Trânsito e Urbanização • Londrina – PR
          </span>
          <span className="cmtu-topbar-tag">Acesso Administrativo</span>
        </div>
      </div>

      <main className="login-main">
        <div className="login-card">
          <div className="login-brand-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-cmtu.png"
              alt="CMTU Londrina — Companhia Municipal de Trânsito e Urbanização"
              className="login-logo-img"
            />
            <div>
              <h1>Painel Administrativo</h1>
              <p>
                Acesso restrito para cadastro inteligente com IA e gestão de
                adoções da CMTU Londrina.
              </p>
            </div>
          </div>

          {!passwordConfigured && (
            <div className="alert alert-warning" role="alert">
              <AlertCircle size={18} />
              <span>
                A variável <code>ADMIN_PASSWORD</code> ainda não está
                configurada no servidor. Defina-a em <code>.env.local</code> e
                reinicie o app.
              </span>
            </div>
          )}

          {error && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 16 }}
          >
            <div className="form-field">
              <label htmlFor="admin-password-input" className="form-label">
                Senha de acesso
              </label>
              <div style={{ position: "relative" }}>
                <input
                  id="admin-password-input"
                  type={showPassword ? "text" : "password"}
                  className="form-input"
                  style={{ paddingRight: 44 }}
                  placeholder="Digite a senha administrativa"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoFocus
                  disabled={loading || !passwordConfigured}
                />
                <button
                  type="button"
                  className="search-clear-btn"
                  style={{ right: 10 }}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%", height: 44 }}
              disabled={loading || !passwordConfigured || !password}
              id="admin-login-submit"
            >
              {loading ? (
                <>
                  <Loader2 size={17} className="spin" />
                  Entrando...
                </>
              ) : (
                "Entrar no painel"
              )}
            </button>
          </form>

          <Link
            href="/"
            className="header-link"
            style={{ alignSelf: "center", marginTop: 4 }}
          >
            <ArrowLeft size={15} />
            Voltar para a vitrine pública
          </Link>
        </div>
      </main>
    </div>
  );
}
