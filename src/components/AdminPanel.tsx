"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  CloudUpload,
  ExternalLink,
  FileText,
  HeartHandshake,
  Loader2,
  LogOut,
  MapPin,
  Pencil,
  RotateCcw,
  Scale,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { AdoptionModal } from "@/components/AdoptionModal";
import { AdoptionReportModal } from "@/components/AdoptionReportModal";
import { CmtuBrand } from "@/components/CmtuBrand";
import { DogEditModal } from "@/components/DogEditModal";
import { EspecieIcon } from "@/components/EspecieIcon";
import { ImportPdfEquinosModal } from "@/components/ImportPdfEquinosModal";
import { SmartUploadForm } from "@/components/SmartUploadForm";
import {
  formatarCpf,
  formatarDataBr,
  formatarPeso,
  isAdocaoHospital,
  LOCAIS_SUGERIDOS_PADRAO,
  obterEspecie,
  obterNomeExibicao,
  type Cao,
  type EspecieAnimal,
  type StatusCao,
} from "@/types/cao";

interface AdminPanelProps {
  initialCaes: Cao[];
  supabaseConfigured: boolean;
  geminiConfigured: boolean;
  initialError?: string | null;
}

interface ToastState {
  message: string;
  isError?: boolean;
}

export function AdminPanel({
  initialCaes,
  supabaseConfigured,
  geminiConfigured,
  initialError = null,
}: AdminPanelProps) {
  const router = useRouter();
  const [caes, setCaes] = useState<Cao[]>(initialCaes);
  const [busca, setBusca] = useState("");
  const [filtroEspecie, setFiltroEspecie] = useState<EspecieAnimal | "todos">(
    "todos"
  );
  const [filtroStatus, setFiltroStatus] = useState<StatusCao | "todos">("todos");

  const [editingCao, setEditingCao] = useState<Cao | null>(null);
  const [adoptingCao, setAdoptingCao] = useState<Cao | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [quickLocationId, setQuickLocationId] = useState<string | null>(null);
  const [quickLocationValue, setQuickLocationValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [importPdfOpen, setImportPdfOpen] = useState(false);

  const [migrandoFotos, setMigrandoFotos] = useState(false);
  const [migracaoResumo, setMigracaoResumo] = useState<{
    totalInicial: number;
    migradas: number;
    falhas: Array<{ id: string; nome: string; erro: string }>;
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function notify(message: string, isError = false) {
    setToast({ message, isError });
  }

  const fotosPendentesCloudinary = useMemo(() => {
    return caes.filter(
      (cao) => cao.foto_url && !cao.foto_url.includes("cloudinary.com")
    );
  }, [caes]);

  async function handleMigrarFotosCloudinary() {
    if (migrandoFotos) return;
    const totalInicial = fotosPendentesCloudinary.length;
    if (totalInicial === 0) {
      notify("Todas as fotos já estão no Cloudinary!");
      return;
    }

    setMigrandoFotos(true);
    setMigracaoResumo({ totalInicial, migradas: 0, falhas: [] });

    let totalMigradas = 0;
    const falhasAcumuladas: Array<{ id: string; nome: string; erro: string }> =
      [];
    const idsIgnorados: string[] = [];

    try {
      let continuar = true;
      let segurancaLoops = 0;

      while (continuar && segurancaLoops < 100) {
        segurancaLoops += 1;
        const response = await fetch("/api/admin/migrar-fotos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ limit: 4, idsIgnorados }),
        });

        const data = (await response.json().catch(() => ({}))) as {
          migrados?: number;
          atualizados?: Array<{ id: string; foto_url: string }>;
          falhas?: Array<{ id: string; nome: string; erro: string }>;
          restantes?: number;
          error?: string;
        };

        if (!response.ok) {
          throw new Error(
            data.error || `Erro HTTP ${response.status} ao migrar fotos.`
          );
        }

        const atualizados = data.atualizados ?? [];
        const falhasLote = data.falhas ?? [];

        if (atualizados.length > 0) {
          const mapaNovasUrls = new Map(
            atualizados.map((item) => [item.id, item.foto_url])
          );
          setCaes((prev) =>
            prev.map((cao) => {
              const novaUrl = mapaNovasUrls.get(cao.id);
              return novaUrl ? { ...cao, foto_url: novaUrl } : cao;
            })
          );
          totalMigradas += atualizados.length;
        }

        for (const f of falhasLote) {
          falhasAcumuladas.push(f);
          idsIgnorados.push(f.id);
        }

        setMigracaoResumo({
          totalInicial,
          migradas: totalMigradas,
          falhas: [...falhasAcumuladas],
        });

        if (
          (data.restantes ?? 0) <= 0 ||
          (atualizados.length === 0 && falhasLote.length === 0)
        ) {
          continuar = false;
        }
      }

      if (falhasAcumuladas.length === 0) {
        notify(
          `Concluído! ${totalMigradas} foto(s) migrada(s) automaticamente para o Cloudinary.`
        );
      } else {
        notify(
          `Migração finalizada: ${totalMigradas} foto(s) migrada(s) e ${falhasAcumuladas.length} falha(s).`,
          totalMigradas === 0
        );
      }
      router.refresh();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao migrar fotos.",
        true
      );
    } finally {
      setMigrandoFotos(false);
    }
  }

  const locaisSugeridos = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const cao of caes) {
      const limpo = cao.localizacao.trim();
      if (!limpo) continue;
      const chave = limpo.toLocaleLowerCase("pt-BR");
      if (!mapa.has(chave)) mapa.set(chave, limpo);
    }
    for (const padrao of LOCAIS_SUGERIDOS_PADRAO) {
      const chave = padrao.toLocaleLowerCase("pt-BR");
      if (!mapa.has(chave)) mapa.set(chave, padrao);
    }
    return Array.from(mapa.values());
  }, [caes]);

  const contadores = useMemo(() => {
    let disponiveis = 0;
    let adotados = 0;
    let cachorros = 0;
    let gatos = 0;
    let equinos = 0;
    for (const cao of caes) {
      if (cao.status === "adotado") adotados += 1;
      else disponiveis += 1;
      const esp = obterEspecie(cao.especie);
      if (esp === "Gato") gatos += 1;
      else if (esp === "Equino") equinos += 1;
      else cachorros += 1;
    }
    return {
      total: caes.length,
      disponiveis,
      adotados,
      cachorros,
      gatos,
      equinos,
    };
  }, [caes]);

  const caesAdotados = useMemo(
    () => caes.filter((cao) => cao.status === "adotado"),
    [caes]
  );

  const caesFiltrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    const termoDigitos = busca.replace(/\D/g, "");
    return caes.filter((cao) => {
      const especie = obterEspecie(cao.especie);
      if (filtroEspecie !== "todos" && especie !== filtroEspecie) {
        return false;
      }
      if (filtroStatus !== "todos" && cao.status !== filtroStatus) {
        return false;
      }
      if (termo) {
        const nomeTexto = (
          cao.nome?.trim() || "aguardando um nome"
        ).toLocaleLowerCase("pt-BR");
        const localTexto = cao.localizacao.toLocaleLowerCase("pt-BR");
        const especieTexto = especie.toLocaleLowerCase("pt-BR");
        const adotanteTexto = (
          cao.adocao?.adotante_nome || ""
        ).toLocaleLowerCase("pt-BR");
        const adotanteCpf = (cao.adocao?.adotante_cpf || "").replace(/\D/g, "");
        return (
          nomeTexto.includes(termo) ||
          localTexto.includes(termo) ||
          especieTexto.includes(termo) ||
          adotanteTexto.includes(termo) ||
          (termoDigitos.length > 0 && adotanteCpf.includes(termoDigitos))
        );
      }
      return true;
    });
  }, [caes, busca, filtroEspecie, filtroStatus]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
      router.refresh();
    } catch {
      notify("Erro ao encerrar sessão.", true);
      setLoggingOut(false);
    }
  }

  async function handleToggleStatus(cao: Cao) {
    if (cao.status === "disponivel") {
      // Abre o formulário de dados do adotante para registrar a adoção
      setAdoptingCao(cao);
      return;
    }

    const confirmar = window.confirm(
      "Deseja recolocar este animal como disponível na vitrine? O registro de dados do adotante vinculado a ele será removido."
    );
    if (!confirmar) return;

    setBusyId(cao.id);
    try {
      const response = await fetch(
        `/api/admin/adocoes?cao_id=${encodeURIComponent(cao.id)}`,
        { method: "DELETE" }
      );
      const data = (await response.json()) as { cao?: Cao; error?: string };
      if (!response.ok || !data.cao) {
        throw new Error(data.error || "Não foi possível atualizar o status.");
      }

      setCaes((prev) =>
        prev.map((item) => (item.id === cao.id ? data.cao! : item))
      );
      notify("Animal recolocado como disponível na vitrine.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar status.",
        true
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveQuickLocation(caoId: string) {
    const novoLocal = quickLocationValue.trim();
    if (!novoLocal) {
      notify("Informe o novo local.", true);
      return;
    }

    setBusyId(caoId);
    try {
      const response = await fetch(`/api/admin/caes/${caoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ localizacao: novoLocal }),
      });
      const data = (await response.json()) as { cao?: Cao; error?: string };
      if (!response.ok || !data.cao) {
        throw new Error(data.error || "Não foi possível alterar o local.");
      }

      setCaes((prev) =>
        prev.map((item) => (item.id === caoId ? data.cao! : item))
      );
      setQuickLocationId(null);
      notify("Localização atualizada com sucesso.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar localização.",
        true
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(caoId: string) {
    setBusyId(caoId);
    try {
      const response = await fetch(`/api/admin/caes/${caoId}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Não foi possível excluir o cadastro.");
      }

      setCaes((prev) => prev.filter((item) => item.id !== caoId));
      setConfirmDeleteId(null);
      notify("Cadastro removido com sucesso.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao excluir registro.",
        true
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="cmtu-topbar">
        <div className="container cmtu-topbar-inner">
          <span className="cmtu-topbar-org">
            Companhia Municipal de Trânsito e Urbanização • Londrina – PR
          </span>
          <span className="cmtu-topbar-tag">
            Painel Administrativo • Adoção de Cães, Gatos e Equinos
          </span>
        </div>
      </div>

      <header className="admin-header">
        <div className="container admin-header-inner">
          <CmtuBrand
            subtitle="Painel Administrativo • CMTU Londrina"
            title="Gestão da Vitrine de Adoção"
            href="/admin"
          />

          <div className="header-actions">
            <button
              type="button"
              className="btn btn-adopt btn-sm"
              onClick={() => setImportPdfOpen(true)}
              id="admin-open-import-pdf-equinos"
            >
              <EspecieIcon especie="Equino" size={15} />
              Importar Equinos (PDF)
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setReportOpen(true)}
              id="admin-open-report-header"
            >
              <FileText size={15} aria-hidden="true" />
              Relatório de Adoções ({contadores.adotados})
            </button>

            <Link href="/" className="header-link" id="admin-back-showcase">
              <ExternalLink size={15} aria-hidden="true" />
              Ver vitrine pública
            </Link>

            <button
              type="button"
              className="header-link"
              onClick={handleLogout}
              disabled={loggingOut}
              id="admin-logout-btn"
            >
              {loggingOut ? (
                <Loader2 size={15} className="spin" />
              ) : (
                <LogOut size={15} aria-hidden="true" />
              )}
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        <div
          className="container"
          style={{ display: "flex", flexDirection: "column", gap: 32 }}
        >
          {(!supabaseConfigured || !geminiConfigured || initialError) && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {!supabaseConfigured && (
                <div className="alert alert-warning" role="alert">
                  <AlertCircle size={18} />
                  <span>
                    Supabase administrativo não configurado. Verifique{" "}
                    <code>NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
                    <code>SUPABASE_SERVICE_ROLE_KEY</code> no{" "}
                    <code>.env.local</code>.
                  </span>
                </div>
              )}

              {!geminiConfigured && (
                <div className="alert alert-warning" role="alert">
                  <AlertCircle size={18} />
                  <span>
                    <code>GEMINI_API_KEY</code> não está configurada. O
                    tratamento de fotos em estúdio, análise biométrica e refino
                    de história exigem uma chave válida do Gemini.
                  </span>
                </div>
              )}

              {initialError && (
                <div className="alert alert-error" role="alert">
                  <AlertCircle size={18} />
                  <span>{initialError}</span>
                </div>
              )}
            </div>
          )}

          {(fotosPendentesCloudinary.length > 0 || migracaoResumo) && (
            <section
              className="panel-card"
              style={{
                border: "1px solid #bfdbfe",
                background: "#eff6ff",
                padding: "18px 20px",
              }}
              aria-label="Migração automática de fotos para o Cloudinary"
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <strong style={{ color: "#1e3a8a", fontSize: 15 }}>
                    {fotosPendentesCloudinary.length > 0
                      ? `${fotosPendentesCloudinary.length} foto(s) ainda estão no servidor antigo`
                      : "Todas as fotos foram migradas para o Cloudinary!"}
                  </strong>
                  <span style={{ color: "#1e40af", fontSize: 13 }}>
                    {migrandoFotos && migracaoResumo
                      ? `Migrando automaticamente... ${migracaoResumo.migradas} de ${migracaoResumo.totalInicial} concluída(s). Não feche esta aba.`
                      : fotosPendentesCloudinary.length > 0
                        ? "Clique no botão ao lado para puxar todas as imagens automaticamente para o Cloudinary e salvar os novos links no banco."
                        : "Agora o catálogo não depende mais do Supabase antigo — pode cancelar o plano pago lá com tranquilidade."}
                  </span>
                  {migracaoResumo && migracaoResumo.falhas.length > 0 && (
                    <span style={{ color: "#b91c1c", fontSize: 12, marginTop: 4 }}>
                      {migracaoResumo.falhas.length} falha(s) — exemplo:{" "}
                      {migracaoResumo.falhas[0].nome} ({migracaoResumo.falhas[0].erro})
                    </span>
                  )}
                </div>

                {fotosPendentesCloudinary.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleMigrarFotosCloudinary}
                    disabled={migrandoFotos}
                    id="admin-migrate-cloudinary-btn"
                  >
                    {migrandoFotos ? (
                      <>
                        <Loader2 size={16} className="spin" />
                        Migrando fotos...
                      </>
                    ) : (
                      <>
                        <CloudUpload size={16} />
                        Migrar {fotosPendentesCloudinary.length} foto(s) para o Cloudinary
                      </>
                    )}
                  </button>
                )}
              </div>
            </section>
          )}

          <SmartUploadForm
            locaisSugeridos={locaisSugeridos}
            onCreated={(novoCao) => setCaes((prev) => [novoCao, ...prev])}
            onNotify={notify}
          />

          <section
            className="panel-card"
            aria-labelledby="gerenciamento-caes-title"
          >
            <div
              className="panel-header"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 14,
                flexWrap: "wrap",
              }}
            >
              <div>
                <h2 id="gerenciamento-caes-title" className="panel-title">
                  Animais cadastrados
                </h2>
                <p className="panel-subtitle">
                  Edite informações de cães e gatos, registre os dados do
                  adotante ao marcar como adotado e gere relatórios completos.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setReportOpen(true)}
                id="admin-open-report-panel"
              >
                <FileText size={15} aria-hidden="true" />
                Gerar Relatório de Adoções ({contadores.adotados})
              </button>
            </div>

            <div className="admin-list-controls">
              <div className="search-field" style={{ maxWidth: 340 }}>
                <Search
                  size={16}
                  className="search-icon"
                  aria-hidden="true"
                />
                <input
                  id="admin-search-input"
                  type="search"
                  className="search-input"
                  placeholder="Filtrar por animal, adotante, CPF ou local..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <div
                  className="filter-pills"
                  role="group"
                  aria-label="Filtrar lista por espécie"
                >
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroEspecie === "todos" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroEspecie("todos")}
                  >
                    Todos ({contadores.total})
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroEspecie === "Cachorro" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroEspecie("Cachorro")}
                  >
                    Cachorros ({contadores.cachorros})
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroEspecie === "Gato" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroEspecie("Gato")}
                  >
                    Gatos ({contadores.gatos})
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroEspecie === "Equino" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroEspecie("Equino")}
                  >
                    Equinos ({contadores.equinos})
                  </button>
                </div>

                <div
                  className="filter-pills"
                  role="group"
                  aria-label="Filtrar lista por status"
                >
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroStatus === "todos" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroStatus("todos")}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroStatus === "disponivel" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroStatus("disponivel")}
                  >
                    Disponíveis ({contadores.disponiveis})
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroStatus === "adotado" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroStatus("adotado")}
                  >
                    Adotados ({contadores.adotados})
                  </button>
                </div>
              </div>
            </div>

            {caesFiltrados.length === 0 ? (
              <div className="empty-state" style={{ margin: "12px auto" }}>
                <p style={{ marginBottom: 0 }}>
                  {caes.length === 0
                    ? "Nenhum animal cadastrado ainda. Utilize o formulário acima para publicar o primeiro animal."
                    : "Nenhum registro corresponde ao filtro atual."}
                </p>
              </div>
            ) : (
              <div className="admin-dogs-list">
                {caesFiltrados.map((cao) => {
                  const { texto: nomeExibicao, semNome } = obterNomeExibicao(
                    cao.nome
                  );
                  const especie = obterEspecie(cao.especie);
                  const isBusy = busyId === cao.id;
                  const isEditingLocation = quickLocationId === cao.id;
                  const isConfirmingDelete = confirmDeleteId === cao.id;

                  return (
                    <article key={cao.id} className="admin-dog-row">
                      <img
                        src={cao.foto_url}
                        alt={nomeExibicao}
                        className="admin-dog-thumb"
                      />

                      <div className="admin-dog-info">
                        <div className="admin-dog-title-row">
                          <h3
                            className={`admin-dog-name ${
                              semNome ? "is-unnamed" : ""
                            }`}
                          >
                            {nomeExibicao}
                          </h3>
                          <span className="inline-badge adotado">
                            <EspecieIcon especie={especie} size={12} />
                            {especie}
                          </span>
                          <span className={`inline-badge ${cao.status}`}>
                            {cao.status === "adotado"
                              ? "Adotado"
                              : "Disponível"}
                          </span>
                        </div>

                        <div className="admin-dog-meta">
                          <span>
                            <UserRound size={14} aria-hidden="true" />
                            {cao.sexo}
                          </span>
                          <span>
                            <Clock size={14} aria-hidden="true" />
                            {cao.idade}
                          </span>
                          <span>
                            <Scale size={14} aria-hidden="true" />
                            {formatarPeso(cao.peso_aproximado)} • {cao.porte}
                          </span>

                          {!isEditingLocation ? (
                            <span
                              style={{
                                color: "var(--ink-primary)",
                                fontWeight: 500,
                              }}
                            >
                              <MapPin
                                size={14}
                                color="#2b5a9e"
                                aria-hidden="true"
                              />
                              {cao.localizacao}
                              <button
                                type="button"
                                className="read-story-btn"
                                style={{ marginLeft: 4, fontSize: "0.78rem" }}
                                onClick={() => {
                                  setQuickLocationId(cao.id);
                                  setQuickLocationValue(cao.localizacao);
                                }}
                                disabled={isBusy}
                              >
                                Alterar local
                              </button>
                            </span>
                          ) : (
                            <span className="quick-location-form">
                              <input
                                type="text"
                                list="locais-cadastrados-datalist"
                                className="quick-location-input"
                                value={quickLocationValue}
                                onChange={(e) =>
                                  setQuickLocationValue(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleSaveQuickLocation(cao.id);
                                  } else if (e.key === "Escape") {
                                    setQuickLocationId(null);
                                  }
                                }}
                                autoFocus
                              />
                              <button
                                type="button"
                                className="btn btn-adopt btn-sm"
                                style={{ height: 30, padding: "0 9px" }}
                                onClick={() => handleSaveQuickLocation(cao.id)}
                                disabled={isBusy}
                                aria-label="Salvar novo local"
                              >
                                <Check size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ height: 30, padding: "0 9px" }}
                                onClick={() => setQuickLocationId(null)}
                                disabled={isBusy}
                                aria-label="Cancelar alteração de local"
                              >
                                <X size={14} />
                              </button>
                            </span>
                          )}
                        </div>
                        {cao.status === "adotado" && (
                          <div
                            style={{
                              marginTop: 6,
                              fontSize: "0.8rem",
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              flexWrap: "wrap",
                            }}
                          >
                            {cao.adocao ? (
                              <>
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 6,
                                    padding: "3px 10px",
                                    borderRadius: 999,
                                    background: "#e9f6ef",
                                    color: "#14613d",
                                    fontWeight: 600,
                                  }}
                                >
                                  <HeartHandshake size={13} aria-hidden="true" />
                                  {isAdocaoHospital(cao.adocao) ? (
                                    <>
                                      Adoção pelo Hospital •{" "}
                                      {formatarDataBr(cao.adocao.data_adocao)}
                                    </>
                                  ) : (
                                    <>
                                      Adotado por {cao.adocao.adotante_nome} (CPF{" "}
                                      {formatarCpf(cao.adocao.adotante_cpf)}) •{" "}
                                      {formatarDataBr(cao.adocao.data_adocao)}
                                    </>
                                  )}
                                </span>
                                {cao.adocao.termo_url && (
                                  <a
                                    href={`/api/admin/adocoes/termo?url=${encodeURIComponent(cao.adocao.termo_url)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      fontSize: "0.78rem",
                                      fontWeight: 700,
                                      color: "#2b5a9e",
                                      textDecoration: "underline",
                                    }}
                                  >
                                    <ExternalLink size={12} />
                                    Ver Termo
                                  </a>
                                )}
                              </>
                            ) : (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  padding: "3px 10px",
                                  borderRadius: 999,
                                  background: "#fcf6e6",
                                  border: "1px solid #ead49e",
                                  color: "#755312",
                                  fontWeight: 600,
                                }}
                              >
                                Dados do adotante não preenchidos
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="admin-dog-actions">
                        {cao.status === "disponivel" ? (
                          <button
                            type="button"
                            className="btn btn-adopt btn-sm"
                            onClick={() => handleToggleStatus(cao)}
                            disabled={isBusy}
                            id={`mark-adopted-${cao.id}`}
                          >
                            {isBusy ? (
                              <Loader2 size={14} className="spin" />
                            ) : (
                              <CheckCircle2 size={14} />
                            )}
                            Marcar como Adotado
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn btn-adopt btn-sm"
                              onClick={() => setAdoptingCao(cao)}
                              disabled={isBusy}
                              id={`adopter-form-${cao.id}`}
                            >
                              <HeartHandshake size={14} />
                              {cao.adocao
                                ? "Dados do Adotante"
                                : "Preencher Adotante"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleToggleStatus(cao)}
                              disabled={isBusy}
                            >
                              {isBusy ? (
                                <Loader2 size={14} className="spin" />
                              ) : (
                                <RotateCcw size={14} />
                              )}
                              Tornar Disponível
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEditingCao(cao)}
                          disabled={isBusy}
                        >
                          <Pencil size={14} />
                          Editar
                        </button>

                        {!isConfirmingDelete ? (
                          <button
                            type="button"
                            className="btn btn-ghost-danger btn-sm"
                            onClick={() => setConfirmDeleteId(cao.id)}
                            disabled={isBusy}
                            aria-label={`Excluir ${nomeExibicao}`}
                          >
                            <Trash2 size={14} />
                            Excluir
                          </button>
                        ) : (
                          <div style={{ display: "inline-flex", gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDelete(cao.id)}
                              disabled={isBusy}
                            >
                              {isBusy ? (
                                <Loader2 size={14} className="spin" />
                              ) : (
                                "Confirmar"
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={isBusy}
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {editingCao && (
        <DogEditModal
          key={editingCao.id}
          cao={editingCao}
          locaisSugeridos={locaisSugeridos}
          onClose={() => setEditingCao(null)}
          onUpdated={(atualizado) => {
            setCaes((prev) =>
              prev.map((item) =>
                item.id === atualizado.id
                  ? { ...atualizado, adocao: item.adocao ?? null }
                  : item
              )
            );
            notify("Cadastro atualizado com sucesso.");
          }}
        />
      )}

      {reportOpen && (
        <AdoptionReportModal
          caesAdotados={caesAdotados}
          onClose={() => setReportOpen(false)}
          onEditAdopter={(cao) => {
            setAdoptingCao(cao);
          }}
        />
      )}

      {adoptingCao && (
        <AdoptionModal
          key={adoptingCao.id}
          cao={adoptingCao}
          locaisSugeridos={locaisSugeridos}
          onClose={() => setAdoptingCao(null)}
          onSaved={(atualizado, mensagemCustom) => {
            setCaes((prev) =>
              prev.map((item) =>
                item.id === atualizado.id ? atualizado : item
              )
            );
            notify(
              mensagemCustom ||
                (adoptingCao.adocao
                  ? "Dados do adotante atualizados com sucesso!"
                  : "Adoção registrada e dados do adotante salvos!")
            );
          }}
        />
      )}

      {importPdfOpen && (
        <ImportPdfEquinosModal
          onClose={() => setImportPdfOpen(false)}
          onImported={(novos) => {
            setCaes((prev) => [...novos, ...prev]);
            notify(
              `${novos.length} equino(s) importado(s) do PDF e publicado(s) no catálogo!`
            );
          }}
        />
      )}

      {toast && (
        <div
          className={`toast-banner ${toast.isError ? "is-error" : ""}`}
          role="status"
          aria-live="polite"
        >
          {toast.isError ? (
            <AlertCircle size={17} />
          ) : (
            <CheckCircle2 size={17} />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
