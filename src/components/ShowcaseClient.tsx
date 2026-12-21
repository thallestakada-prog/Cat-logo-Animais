"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  Cat,
  Dog,
  Heart,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { CmtuBrand } from "@/components/CmtuBrand";
import { DogCard } from "@/components/DogCard";
import { EspecieIcon } from "@/components/EspecieIcon";
import { StoryModal } from "@/components/StoryModal";
import {
  obterEspecie,
  PORTES_VALIDOS,
  SEXOS_VALIDOS,
  type Cao,
  type EspecieAnimal,
  type PorteCao,
  type SexoCao,
} from "@/types/cao";

interface ShowcaseClientProps {
  initialCaes: Cao[];
  supabaseConfigured: boolean;
  initialError?: string | null;
  whatsappNumber?: string;
}

export function ShowcaseClient({
  initialCaes,
  supabaseConfigured,
  initialError = null,
  whatsappNumber,
}: ShowcaseClientProps) {
  const [caes, setCaes] = useState<Cao[]>(initialCaes);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const [busca, setBusca] = useState("");
  const [filtroEspecie, setFiltroEspecie] = useState<EspecieAnimal | "todos">(
    "todos"
  );
  const [filtroSexo, setFiltroSexo] = useState<SexoCao | "todos">("todos");
  const [filtroPorte, setFiltroPorte] = useState<PorteCao | "todos">("todos");
  const [filtroLocal, setFiltroLocal] = useState<string>("todos");
  const [mostrarAdotados, setMostrarAdotados] = useState(false);

  const [caoSelecionado, setCaoSelecionado] = useState<Cao | null>(null);

  // Locais populados dinamicamente com os locais cadastrados no banco
  const locaisDisponiveis = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const cao of caes) {
      const limpo = cao.localizacao.trim();
      if (!limpo) continue;
      const chave = limpo.toLocaleLowerCase("pt-BR");
      if (!mapa.has(chave)) {
        mapa.set(chave, limpo);
      }
    }
    return Array.from(mapa.values()).sort((a, b) =>
      a.localeCompare(b, "pt-BR")
    );
  }, [caes]);

  const totalAdotados = useMemo(
    () => caes.filter((c) => c.status === "adotado").length,
    [caes]
  );

  const caesFiltrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");

    return caes.filter((cao) => {
      if (!mostrarAdotados && cao.status !== "disponivel") {
        return false;
      }

      const especie = obterEspecie(cao.especie);
      if (filtroEspecie !== "todos" && especie !== filtroEspecie) {
        return false;
      }

      if (filtroSexo !== "todos" && cao.sexo !== filtroSexo) {
        return false;
      }

      if (filtroPorte !== "todos" && cao.porte !== filtroPorte) {
        return false;
      }

      if (
        filtroLocal !== "todos" &&
        cao.localizacao.trim().toLocaleLowerCase("pt-BR") !==
          filtroLocal.toLocaleLowerCase("pt-BR")
      ) {
        return false;
      }

      if (termo) {
        const nomeTexto = (
          cao.nome?.trim() || "aguardando um nome"
        ).toLocaleLowerCase("pt-BR");
        const localTexto = cao.localizacao.toLocaleLowerCase("pt-BR");
        const especieTexto = especie.toLocaleLowerCase("pt-BR");
        return (
          nomeTexto.includes(termo) ||
          localTexto.includes(termo) ||
          especieTexto.includes(termo)
        );
      }

      return true;
    });
  }, [
    caes,
    busca,
    filtroEspecie,
    filtroSexo,
    filtroPorte,
    filtroLocal,
    mostrarAdotados,
  ]);

  const temFiltrosAtivos =
    busca.trim().length > 0 ||
    filtroEspecie !== "todos" ||
    filtroSexo !== "todos" ||
    filtroPorte !== "todos" ||
    filtroLocal !== "todos";

  function limparFiltros() {
    setBusca("");
    setFiltroEspecie("todos");
    setFiltroSexo("todos");
    setFiltroPorte("todos");
    setFiltroLocal("todos");
  }

  function textoContagem(qtd: number): string {
    if (filtroEspecie === "Cachorro") {
      return qtd === 1 ? "cachorro encontrado" : "cachorros encontrados";
    }
    if (filtroEspecie === "Gato") {
      return qtd === 1 ? "gato encontrado" : "gatos encontrados";
    }
    if (filtroEspecie === "Equino") {
      return qtd === 1 ? "equino encontrado" : "equinos encontrados";
    }
    return qtd === 1 ? "animal encontrado" : "animais encontrados";
  }

  async function recarregarVitrine() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/caes", { cache: "no-store" });
      const data = (await response.json()) as {
        caes?: Cao[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || "Não foi possível atualizar a vitrine.");
      }
      setCaes(data.caes ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao atualizar a lista de animais."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="cmtu-topbar">
        <div className="container cmtu-topbar-inner">
          <span className="cmtu-topbar-org">
            Companhia Municipal de Trânsito e Urbanização • Londrina – PR
          </span>
          <div className="cmtu-topbar-right">
            <span className="cmtu-topbar-tag">
              Programa de Adoção Responsável
            </span>
          </div>
        </div>
      </div>

      <header className="site-header">
        <div className="container">
          <div className="header-top">
            <CmtuBrand
              subtitle="Bem-Estar Animal • CMTU Londrina"
              title="Vitrine de Adoção de Cães, Gatos e Equinos"
            />

            <div className="header-actions">
              <Link href="/admin" className="header-link" id="nav-admin-link">
                <ShieldCheck size={15} aria-hidden="true" />
                Área administrativa
              </Link>
            </div>
          </div>

          <div
            className="filters-bar"
            role="search"
            aria-label="Filtrar animais"
          >
            <div className="filters-primary-row">
              <div className="search-field">
                <Search
                  size={17}
                  className="search-icon"
                  aria-hidden="true"
                />
                <input
                  id="search-dogs-input"
                  type="search"
                  className="search-input"
                  placeholder="Buscar por nome, espécie ou local onde está..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  aria-label="Buscar por nome, espécie ou localização"
                />
                {busca && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => setBusca("")}
                    aria-label="Limpar busca"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <div className="filters-horizontal">
                <div
                  className="filter-pills"
                  role="group"
                  aria-label="Filtrar por espécie"
                >
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroEspecie === "todos" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroEspecie("todos")}
                    id="filter-especie-todos"
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroEspecie === "Cachorro" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroEspecie("Cachorro")}
                    id="filter-especie-cachorro"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <Dog size={14} aria-hidden="true" />
                    Cachorros
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroEspecie === "Gato" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroEspecie("Gato")}
                    id="filter-especie-gato"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <Cat size={14} aria-hidden="true" />
                    Gatos
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroEspecie === "Equino" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroEspecie("Equino")}
                    id="filter-especie-equino"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <EspecieIcon especie="Equino" size={14} />
                    Equinos
                  </button>
                </div>

                <div
                  className="filter-pills"
                  role="group"
                  aria-label="Filtrar por sexo"
                >
                  <button
                    type="button"
                    className={`filter-pill ${
                      filtroSexo === "todos" ? "is-active" : ""
                    }`}
                    onClick={() => setFiltroSexo("todos")}
                  >
                    Todos
                  </button>
                  {SEXOS_VALIDOS.map((sexo) => (
                    <button
                      key={sexo}
                      type="button"
                      className={`filter-pill ${
                        filtroSexo === sexo ? "is-active" : ""
                      }`}
                      onClick={() => setFiltroSexo(sexo)}
                    >
                      {sexo}
                    </button>
                  ))}
                </div>

                <div className="filter-select-wrap">
                  <select
                    id="filter-porte-select"
                    aria-label="Filtrar por porte"
                    className={`filter-select ${
                      filtroPorte !== "todos" ? "is-active" : ""
                    }`}
                    value={filtroPorte}
                    onChange={(e) =>
                      setFiltroPorte(e.target.value as PorteCao | "todos")
                    }
                  >
                    <option value="todos">Porte: Todos</option>
                    {PORTES_VALIDOS.map((porte) => (
                      <option key={porte} value={porte}>
                        Porte: {porte}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="filter-select-wrap">
                  <select
                    id="filter-local-select"
                    aria-label="Filtrar por local onde está"
                    className={`filter-select ${
                      filtroLocal !== "todos" ? "is-active" : ""
                    }`}
                    value={filtroLocal}
                    onChange={(e) => setFiltroLocal(e.target.value)}
                  >
                    <option value="todos">Local: Todos</option>
                    {locaisDisponiveis.map((local) => (
                      <option key={local} value={local}>
                        {local}
                      </option>
                    ))}
                  </select>
                </div>

                {temFiltrosAtivos && (
                  <button
                    type="button"
                    className="clear-filters-btn"
                    onClick={limparFiltros}
                    id="clear-filters-btn"
                  >
                    Limpar filtros
                  </button>
                )}

                {totalAdotados > 0 && (
                  <label className="adopted-toggle" htmlFor="toggle-adopted">
                    <input
                      id="toggle-adopted"
                      type="checkbox"
                      checked={mostrarAdotados}
                      onChange={(e) => setMostrarAdotados(e.target.checked)}
                    />
                    <span>Ver já adotados ({totalAdotados})</span>
                  </label>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="showcase-main">
        <div className="container">
          {!supabaseConfigured ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <AlertCircle size={24} />
              </div>
              <h2>Configure o Supabase para iniciar a vitrine</h2>
              <p>
                Defina <code>NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> no arquivo{" "}
                <code>.env.local</code> e execute o script{" "}
                <code>schema.sql</code> no Supabase SQL Editor.
              </p>
              <Link href="/admin" className="btn btn-primary">
                Ir para o painel administrativo
              </Link>
            </div>
          ) : error ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <AlertCircle size={24} />
              </div>
              <h2>Não foi possível carregar os animais</h2>
              <p>{error}</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={recarregarVitrine}
                disabled={loading}
              >
                <RefreshCw
                  size={16}
                  className={loading ? "spin" : undefined}
                />
                Tentar novamente
              </button>
            </div>
          ) : loading ? (
            <div className="dogs-grid" aria-busy="true">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="dog-card">
                  <div
                    className="dog-photo-wrap skeleton-box"
                    style={{ borderRadius: 0 }}
                  />
                  <div className="dog-card-body">
                    <div
                      className="skeleton-box"
                      style={{ height: 26, width: "62%" }}
                    />
                    <div
                      className="skeleton-box"
                      style={{ height: 54, width: "100%" }}
                    />
                    <div
                      className="skeleton-box"
                      style={{ height: 64, width: "100%" }}
                    />
                    <div
                      className="skeleton-box"
                      style={{ height: 44, width: "100%", borderRadius: 12 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="results-meta">
                <p className="results-count">
                  <strong>{caesFiltrados.length}</strong>{" "}
                  {textoContagem(caesFiltrados.length)}
                  {!mostrarAdotados ? " disponíveis para adoção" : ""}
                </p>
              </div>

              {caesFiltrados.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <Heart size={24} />
                  </div>
                  <h2>
                    {temFiltrosAtivos
                      ? "Nenhum animal encontrado com esses filtros"
                      : "Nenhum animal disponível no momento"}
                  </h2>
                  <p>
                    {temFiltrosAtivos
                      ? "Tente ajustar o termo de busca ou limpar os filtros selecionados."
                      : "Novos cães e gatos cadastrados pelo painel administrativo da CMTU aparecerão aqui automaticamente."}
                  </p>
                  {temFiltrosAtivos && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={limparFiltros}
                    >
                      Limpar filtros
                    </button>
                  )}
                </div>
              ) : (
                <section
                  className="dogs-grid"
                  aria-label="Lista de cães e gatos para adoção"
                >
                  {caesFiltrados.map((cao) => (
                    <DogCard
                      key={cao.id}
                      cao={cao}
                      whatsappNumber={whatsappNumber}
                      onReadStory={setCaoSelecionado}
                    />
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-cmtu.png"
              alt="CMTU Londrina"
              className="footer-logo-img"
            />
            <div>
              <span className="footer-org-title">
                CMTU Londrina — Companhia Municipal de Trânsito e Urbanização
              </span>
              <span className="footer-org-sub">
                Iniciativa de Bem-Estar Animal e Adoção Responsável de Cães,
                Gatos e Equinos
              </span>
            </div>
          </div>

          <div className="footer-note">
            Cada adoção é um compromisso de cuidado, carinho e respeito.
          </div>
        </div>
      </footer>

      <StoryModal
        cao={caoSelecionado}
        whatsappNumber={whatsappNumber}
        onClose={() => setCaoSelecionado(null)}
      />
    </>
  );
}
