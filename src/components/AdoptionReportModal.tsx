"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Download,
  FileText,
  Pencil,
  Printer,
  Search,
  X,
} from "lucide-react";
import {
  formatarCpf,
  formatarDataBr,
  formatarTelefone,
  isAdocaoHospital,
  obterEspecie,
  obterNomeExibicao,
  type Cao,
  type EspecieAnimal,
} from "@/types/cao";

interface AdoptionReportModalProps {
  caesAdotados: Cao[];
  onClose: () => void;
  onEditAdopter: (cao: Cao) => void;
}

function escaparCsv(valor: string | null | undefined): string {
  const texto = (valor ?? "").replace(/\r?\n/g, " ").trim();
  if (texto.includes(";") || texto.includes('"') || texto.includes("\n")) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

function escaparHtml(valor: string | null | undefined): string {
  return (valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function AdoptionReportModal({
  caesAdotados,
  onClose,
  onEditAdopter,
}: AdoptionReportModalProps) {
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [filtroEspecie, setFiltroEspecie] = useState<EspecieAnimal | "todos">(
    "todos"
  );
  const [filtroLocal, setFiltroLocal] = useState("todos");
  const [busca, setBusca] = useState("");

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const locaisDisponiveis = useMemo(() => {
    const set = new Set<string>();
    for (const c of caesAdotados) {
      const local = (c.adocao?.local_adocao || c.localizacao || "").trim();
      if (local) set.add(local);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [caesAdotados]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    const termoDigitos = busca.replace(/\D/g, "");

    return [...caesAdotados]
      .filter((cao) => {
        const especie = obterEspecie(cao.especie);
        if (filtroEspecie !== "todos" && especie !== filtroEspecie) {
          return false;
        }

        const localRef = (
          cao.adocao?.local_adocao ||
          cao.localizacao ||
          ""
        ).trim();
        if (filtroLocal !== "todos" && localRef !== filtroLocal) {
          return false;
        }

        const dataRef = cao.adocao?.data_adocao?.slice(0, 10) || "";
        if (dataInicio && (!dataRef || dataRef < dataInicio)) {
          return false;
        }
        if (dataFim && (!dataRef || dataRef > dataFim)) {
          return false;
        }

        if (termo) {
          const nomeAnimal = (cao.nome || "sem nome").toLocaleLowerCase("pt-BR");
          const nomeAdotante = (
            cao.adocao?.adotante_nome || ""
          ).toLocaleLowerCase("pt-BR");
          const cpfAdotante = (cao.adocao?.adotante_cpf || "").replace(/\D/g, "");
          const bairro = (cao.adocao?.adotante_bairro || "").toLocaleLowerCase(
            "pt-BR"
          );
          const matchTexto =
            nomeAnimal.includes(termo) ||
            nomeAdotante.includes(termo) ||
            bairro.includes(termo) ||
            localRef.toLocaleLowerCase("pt-BR").includes(termo);
          const matchCpf =
            termoDigitos.length > 0 && cpfAdotante.includes(termoDigitos);
          if (!matchTexto && !matchCpf) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const da = a.adocao?.data_adocao || a.created_at || "";
        const db = b.adocao?.data_adocao || b.created_at || "";
        return db.localeCompare(da);
      });
  }, [caesAdotados, dataInicio, dataFim, filtroEspecie, filtroLocal, busca]);

  const resumo = useMemo(() => {
    let cachorros = 0;
    let gatos = 0;
    let comFicha = 0;
    for (const c of filtrados) {
      if (obterEspecie(c.especie) === "Gato") gatos += 1;
      else cachorros += 1;
      if (c.adocao) comFicha += 1;
    }
    return {
      total: filtrados.length,
      cachorros,
      gatos,
      comFicha,
      semFicha: filtrados.length - comFicha,
    };
  }, [filtrados]);

  function handleExportCsv() {
    const cabecalho = [
      "Data da Adoção",
      "Animal",
      "Espécie",
      "Sexo",
      "Porte",
      "Idade",
      "Adotante",
      "CPF",
      "RG",
      "Telefone / WhatsApp",
      "E-mail",
      "Endereço",
      "Bairro",
      "Cidade",
      "Local / Evento da Adoção",
      "Observações",
      "Termo Anexado (URL)",
    ];

    const linhas = filtrados.map((cao) => {
      const a = cao.adocao;
      const { texto: nomeAnimal } = obterNomeExibicao(cao.nome);
      return [
        formatarDataBr(a?.data_adocao),
        nomeAnimal,
        obterEspecie(cao.especie),
        cao.sexo,
        cao.porte,
        cao.idade,
        a?.adotante_nome ?? "Não preenchido",
        a?.adotante_cpf ? formatarCpf(a.adotante_cpf) : "",
        a?.adotante_rg ?? "",
        a?.adotante_telefone ? formatarTelefone(a.adotante_telefone) : "",
        a?.adotante_email ?? "",
        a?.adotante_endereco ?? "",
        a?.adotante_bairro ?? "",
        a?.adotante_cidade ?? "",
        a?.local_adocao || cao.localizacao,
        a?.observacoes ?? "",
        a?.termo_url ?? "",
      ]
        .map(escaparCsv)
        .join(";");
    });

    const csvContent = "\uFEFF" + [cabecalho.join(";"), ...linhas].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const hoje = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `relatorio-adocoes-cmtu-${hoje}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handlePrintReport() {
    const janela = window.open("", "_blank", "width=1100,height=800");
    if (!janela) return;

    const periodoTexto =
      dataInicio || dataFim
        ? `${dataInicio ? formatarDataBr(dataInicio) : "Início"} até ${
            dataFim ? formatarDataBr(dataFim) : "Hoje"
          }`
        : "Todo o período";

    const emitidoEm = new Date().toLocaleString("pt-BR");
    const logoUrl = `${window.location.origin}/images/logo-cmtu.png`;

    const linhasHtml = filtrados
      .map((cao, idx) => {
        const a = cao.adocao;
        const hospital = isAdocaoHospital(a);
        const { texto: nomeAnimal } = obterNomeExibicao(cao.nome);
        return `
          <tr>
            <td>${idx + 1}</td>
            <td style="white-space:nowrap">${escaparHtml(formatarDataBr(a?.data_adocao))}</td>
            <td><strong>${escaparHtml(nomeAnimal)}</strong><br/><span class="muted">${escaparHtml(obterEspecie(cao.especie))} • ${escaparHtml(cao.sexo)} • ${escaparHtml(cao.porte)}</span></td>
            <td>${
              a
                ? hospital
                  ? `<strong>${escaparHtml(a.adotante_nome)}</strong><br/><span class="muted">Sem dados do adotante</span>`
                  : `<strong>${escaparHtml(a.adotante_nome)}</strong><br/><span class="muted">CPF: ${escaparHtml(formatarCpf(a.adotante_cpf))}${a.adotante_rg ? ` • RG: ${escaparHtml(a.adotante_rg)}` : ""}</span>`
                : `<span class="pending">Dados não preenchidos</span>`
            }</td>
            <td>${
              a && !hospital
                ? `${escaparHtml(formatarTelefone(a.adotante_telefone))}${a.adotante_email ? `<br/><span class="muted">${escaparHtml(a.adotante_email)}</span>` : ""}`
                : "—"
            }</td>
            <td>${
              a && !hospital
                ? `${escaparHtml(a.adotante_endereco)}${a.adotante_bairro ? ` — ${escaparHtml(a.adotante_bairro)}` : ""}<br/><span class="muted">${escaparHtml(a.adotante_cidade)}</span>`
                : "—"
            }</td>
            <td>${escaparHtml(a?.local_adocao || cao.localizacao)}${a?.observacoes ? `<br/><span class="muted">${escaparHtml(a.observacoes)}</span>` : ""}</td>
          </tr>
        `;
      })
      .join("");

    janela.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório de Adoções — CMTU Londrina</title>
  <style>
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 24px; color: #181828; font-size: 12px; }
    .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #1d1c3e; padding-bottom: 12px; margin-bottom: 16px; }
    .brand { display: flex; align-items: center; gap: 14px; }
    .brand img { height: 52px; width: auto; }
    .title h1 { margin: 0; font-size: 17px; color: #1d1c3e; }
    .title p { margin: 3px 0 0; color: #4c5166; font-size: 11px; }
    .meta { text-align: right; font-size: 11px; color: #4c5166; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .kpi { border: 1px solid #d3d7e8; border-radius: 8px; padding: 10px 12px; background: #f8f9fc; }
    .kpi span { display: block; font-size: 10px; text-transform: uppercase; color: #4c5166; font-weight: bold; }
    .kpi strong { display: block; font-size: 18px; color: #1d1c3e; margin-top: 3px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #d3d7e8; padding: 7px 8px; text-align: left; vertical-align: top; }
    th { background: #1d1c3e; color: #fff; font-size: 11px; }
    tr:nth-child(even) td { background: #f9fafd; }
    .muted { color: #5b6278; font-size: 10.5px; }
    .pending { color: #9a3412; font-weight: bold; font-size: 11px; }
    .footer { margin-top: 36px; display: flex; justify-content: space-between; gap: 40px; }
    .sig { flex: 1; border-top: 1px solid #4c5166; padding-top: 6px; text-align: center; font-size: 11px; color: #4c5166; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <img src="${logoUrl}" alt="CMTU Londrina" />
      <div class="title">
        <h1>Relatório de Adoções de Cães e Gatos</h1>
        <p>CMTU — Companhia Municipal de Trânsito e Urbanização • Bem-Estar Animal • Londrina – PR</p>
      </div>
    </div>
    <div class="meta">
      <div><strong>Período:</strong> ${escaparHtml(periodoTexto)}</div>
      <div><strong>Espécie:</strong> ${escaparHtml(filtroEspecie === "todos" ? "Todas" : filtroEspecie)}</div>
      <div><strong>Emitido em:</strong> ${escaparHtml(emitidoEm)}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><span>Total de Adoções</span><strong>${resumo.total}</strong></div>
    <div class="kpi"><span>Cachorros</span><strong>${resumo.cachorros}</strong></div>
    <div class="kpi"><span>Gatos</span><strong>${resumo.gatos}</strong></div>
    <div class="kpi"><span>Fichas Completas</span><strong>${resumo.comFicha} / ${resumo.total}</strong></div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:28px">#</th>
        <th style="width:76px">Data</th>
        <th>Animal</th>
        <th>Adotante / Documentos</th>
        <th>Contato</th>
        <th>Endereço</th>
        <th>Local / Observações</th>
      </tr>
    </thead>
    <tbody>
      ${linhasHtml || '<tr><td colspan="7" style="text-align:center;padding:18px">Nenhuma adoção encontrada para os filtros selecionados.</td></tr>'}
    </tbody>
  </table>

  <div class="footer">
    <div class="sig">Responsável pela Emissão — CMTU Londrina</div>
    <div class="sig">Diretoria / Coordenação de Bem-Estar Animal</div>
  </div>

  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 250); };
  </script>
</body>
</html>`);
    janela.document.close();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-dialog"
        style={{ maxWidth: 1020, width: "96vw", maxHeight: "90vh", display: "flex", flexDirection: "column" }}
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <FileText size={20} color="#1d1c3e" aria-hidden="true" />
            <div>
              <h2 id="report-modal-heading" className="modal-title">
                Relatório de Animais Adotados
              </h2>
              <p style={{ fontSize: 12, color: "#5b6278", marginTop: 2 }}>
                Filtre por período, espécie ou local e exporte em Excel (CSV) ou PDF/Impressão oficial da CMTU.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Fechar relatório"
          >
            <X size={18} />
          </button>
        </div>

        <div className="story-modal-body" style={{ overflowY: "auto", flex: 1 }}>
          {/* Filtros */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))",
              gap: 10,
              marginBottom: 16,
              padding: 12,
              borderRadius: 12,
              background: "#f4f6fb",
              border: "1px solid #dfe3ee",
            }}
          >
            <div>
              <label
                htmlFor="rel-busca"
                style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#4c5166", marginBottom: 4 }}
              >
                Buscar (adotante, CPF ou animal)
              </label>
              <div style={{ position: "relative" }}>
                <Search
                  size={14}
                  style={{
                    position: "absolute",
                    left: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "#767c94",
                  }}
                />
                <input
                  id="rel-busca"
                  type="search"
                  className="form-input"
                  style={{ paddingLeft: 30, height: 36, fontSize: 13 }}
                  placeholder="Nome, CPF, bairro..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="rel-inicio"
                style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#4c5166", marginBottom: 4 }}
              >
                Data inicial
              </label>
              <input
                id="rel-inicio"
                type="date"
                className="form-input"
                style={{ height: 36, fontSize: 13 }}
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="rel-fim"
                style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#4c5166", marginBottom: 4 }}
              >
                Data final
              </label>
              <input
                id="rel-fim"
                type="date"
                className="form-input"
                style={{ height: 36, fontSize: 13 }}
                value={dataFim}
                onChange={(e) => setDataFim(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="rel-especie"
                style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#4c5166", marginBottom: 4 }}
              >
                Espécie
              </label>
              <select
                id="rel-especie"
                className="form-input"
                style={{ height: 36, fontSize: 13 }}
                value={filtroEspecie}
                onChange={(e) =>
                  setFiltroEspecie(e.target.value as EspecieAnimal | "todos")
                }
              >
                <option value="todos">Todas</option>
                <option value="Cachorro">Cachorro</option>
                <option value="Gato">Gato</option>
                <option value="Equino">Equino</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="rel-local"
                style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#4c5166", marginBottom: 4 }}
              >
                Local / Evento
              </label>
              <select
                id="rel-local"
                className="form-input"
                style={{ height: 36, fontSize: 13 }}
                value={filtroLocal}
                onChange={(e) => setFiltroLocal(e.target.value)}
              >
                <option value="todos">Todos os locais</option>
                {locaisDisponiveis.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Indicadores */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: 10,
              marginBottom: 16,
            }}
          >
            <div style={{ padding: "10px 14px", borderRadius: 10, border: "1px solid #dfe3ee", background: "#fff" }}>
              <span style={{ fontSize: 11, color: "#5b6278", fontWeight: 700, textTransform: "uppercase" }}>
                Total Adotados
              </span>
              <strong style={{ display: "block", fontSize: 22, color: "#1d1c3e" }}>
                {resumo.total}
              </strong>
            </div>
            <div style={{ padding: "10px 14px", borderRadius: 10, border: "1px solid #dfe3ee", background: "#fff" }}>
              <span style={{ fontSize: 11, color: "#5b6278", fontWeight: 700, textTransform: "uppercase" }}>
                Cachorros
              </span>
              <strong style={{ display: "block", fontSize: 22, color: "#2b5a9e" }}>
                {resumo.cachorros}
              </strong>
            </div>
            <div style={{ padding: "10px 14px", borderRadius: 10, border: "1px solid #dfe3ee", background: "#fff" }}>
              <span style={{ fontSize: 11, color: "#5b6278", fontWeight: 700, textTransform: "uppercase" }}>
                Gatos
              </span>
              <strong style={{ display: "block", fontSize: 22, color: "#1b7a4e" }}>
                {resumo.gatos}
              </strong>
            </div>
            <div style={{ padding: "10px 14px", borderRadius: 10, border: "1px solid #dfe3ee", background: "#fff" }}>
              <span style={{ fontSize: 11, color: "#5b6278", fontWeight: 700, textTransform: "uppercase" }}>
                Fichas Completas
              </span>
              <strong style={{ display: "block", fontSize: 22, color: resumo.semFicha > 0 ? "#b45309" : "#1b7a4e" }}>
                {resumo.comFicha} / {resumo.total}
              </strong>
            </div>
          </div>

          {/* Tabela */}
          {filtrados.length === 0 ? (
            <div className="empty-state" style={{ margin: "12px auto" }}>
              <p style={{ marginBottom: 0 }}>
                Nenhum animal adotado encontrado para os filtros selecionados.
              </p>
            </div>
          ) : (
            <div style={{ overflowX: "auto", border: "1px solid #dfe3ee", borderRadius: 12 }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 13,
                  background: "#fff",
                }}
              >
                <thead>
                  <tr style={{ background: "#1d1c3e", color: "#fff", textAlign: "left" }}>
                    <th style={{ padding: "10px 12px", fontWeight: 600 }}>Data</th>
                    <th style={{ padding: "10px 12px", fontWeight: 600 }}>Animal</th>
                    <th style={{ padding: "10px 12px", fontWeight: 600 }}>Adotante / CPF</th>
                    <th style={{ padding: "10px 12px", fontWeight: 600 }}>Contato</th>
                    <th style={{ padding: "10px 12px", fontWeight: 600 }}>Endereço / Local</th>
                    <th style={{ padding: "10px 12px", fontWeight: 600, textAlign: "right" }}>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((cao) => {
                    const a = cao.adocao;
                    const { texto: nomeAnimal } = obterNomeExibicao(cao.nome);
                    return (
                      <tr key={cao.id} style={{ borderTop: "1px solid #eceef5" }}>
                        <td style={{ padding: "10px 12px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                          {formatarDataBr(a?.data_adocao)}
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <strong style={{ color: "#1d1c3e" }}>{nomeAnimal}</strong>
                          <div style={{ fontSize: 11.5, color: "#5b6278" }}>
                            {obterEspecie(cao.especie)} • {cao.sexo} • {cao.porte}
                          </div>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          {a ? (
                            isAdocaoHospital(a) ? (
                              <>
                                <span
                                  style={{
                                    display: "inline-block",
                                    padding: "2px 8px",
                                    borderRadius: 999,
                                    background: "#eff6ff",
                                    color: "#1e40af",
                                    border: "1px solid #bfdbfe",
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                  }}
                                >
                                  {a.adotante_nome}
                                </span>
                                <div style={{ fontSize: 11.5, color: "#5b6278", marginTop: 2 }}>
                                  Sem dados do adotante
                                </div>
                              </>
                            ) : (
                              <>
                                <strong>{a.adotante_nome}</strong>
                                <div style={{ fontSize: 11.5, color: "#5b6278", fontVariantNumeric: "tabular-nums" }}>
                                  CPF: {formatarCpf(a.adotante_cpf)}
                                  {a.adotante_rg ? ` • RG: ${a.adotante_rg}` : ""}
                                </div>
                              </>
                            )
                          ) : (
                            <span
                              style={{
                                display: "inline-block",
                                padding: "2px 8px",
                                borderRadius: 999,
                                background: "#fef3c7",
                                color: "#92400e",
                                fontSize: 11.5,
                                fontWeight: 600,
                              }}
                            >
                              Pendente de preenchimento
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "10px 12px", fontVariantNumeric: "tabular-nums" }}>
                          {a && !isAdocaoHospital(a) ? (
                            <>
                              <div>{formatarTelefone(a.adotante_telefone)}</div>
                              {a.adotante_email && (
                                <div style={{ fontSize: 11.5, color: "#5b6278" }}>
                                  {a.adotante_email}
                                </div>
                              )}
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          {a && !isAdocaoHospital(a) ? (
                            <>
                              <div>
                                {a.adotante_endereco}
                                {a.adotante_bairro ? ` — ${a.adotante_bairro}` : ""}
                              </div>
                              <div style={{ fontSize: 11.5, color: "#5b6278" }}>
                                {a.local_adocao || cao.localizacao}
                              </div>
                            </>
                          ) : (
                            <span style={{ color: "#5b6278" }}>
                              {a?.local_adocao || cao.localizacao}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "10px 12px", textAlign: "right", whiteSpace: "nowrap" }}>
                          <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                            {a?.termo_url && (
                              <a
                                href={`/api/admin/adocoes/termo?url=${encodeURIComponent(a.termo_url)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-secondary btn-sm"
                              >
                                Ver Termo
                              </a>
                            )}
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onEditAdopter(cao)}
                            >
                              <Pencil size={13} />
                              {a ? "Editar" : "Preencher"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Fechar
          </button>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExportCsv}
              disabled={filtrados.length === 0}
              id="report-export-csv-btn"
            >
              <Download size={16} />
              Exportar Excel (.CSV)
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handlePrintReport}
              disabled={filtrados.length === 0}
              id="report-print-pdf-btn"
            >
              <Printer size={16} />
              Imprimir / Salvar PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
