"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  HeartHandshake,
  Loader2,
  X,
} from "lucide-react";
import {
  formatarCpf,
  formatarTelefone,
  obterEspecie,
  obterNomeExibicao,
  somenteDigitos,
  validarCpf,
  type Cao,
} from "@/types/cao";

interface AdoptionModalProps {
  cao: Cao;
  locaisSugeridos: string[];
  onClose: () => void;
  onSaved: (caoAtualizado: Cao) => void;
}

function hojeIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AdoptionModal({
  cao,
  locaisSugeridos,
  onClose,
  onSaved,
}: AdoptionModalProps) {
  const existente = cao.adocao ?? null;
  const { texto: nomeAnimal } = obterNomeExibicao(cao.nome);
  const especie = obterEspecie(cao.especie);

  const [dataAdocao, setDataAdocao] = useState(
    existente?.data_adocao?.slice(0, 10) || hojeIso()
  );
  const [adotanteNome, setAdotanteNome] = useState(
    existente?.adotante_nome ?? ""
  );
  const [adotanteCpf, setAdotanteCpf] = useState(
    existente?.adotante_cpf ? formatarCpf(existente.adotante_cpf) : ""
  );
  const [adotanteRg, setAdotanteRg] = useState(existente?.adotante_rg ?? "");
  const [adotanteTelefone, setAdotanteTelefone] = useState(
    existente?.adotante_telefone
      ? formatarTelefone(existente.adotante_telefone)
      : ""
  );
  const [adotanteEmail, setAdotanteEmail] = useState(
    existente?.adotante_email ?? ""
  );
  const [adotanteEndereco, setAdotanteEndereco] = useState(
    existente?.adotante_endereco ?? ""
  );
  const [adotanteBairro, setAdotanteBairro] = useState(
    existente?.adotante_bairro ?? ""
  );
  const [adotanteCidade, setAdotanteCidade] = useState(
    existente?.adotante_cidade ?? "Londrina - PR"
  );
  const [localAdocao, setLocalAdocao] = useState(
    existente?.local_adocao ?? cao.localizacao ?? ""
  );
  const [observacoes, setObservacoes] = useState(existente?.observacoes ?? "");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [saving, onClose]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (adotanteNome.trim().length < 3) {
      setError("Informe o nome completo do adotante.");
      return;
    }
    if (!validarCpf(adotanteCpf)) {
      setError("CPF inválido. Verifique os 11 dígitos informados.");
      return;
    }
    if (somenteDigitos(adotanteTelefone).length < 10) {
      setError("Informe um telefone ou WhatsApp válido com DDD.");
      return;
    }
    if (adotanteEndereco.trim().length < 4) {
      setError("Informe o endereço (rua e número) do adotante.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/adocoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cao_id: cao.id,
          data_adocao: dataAdocao,
          adotante_nome: adotanteNome.trim(),
          adotante_cpf: somenteDigitos(adotanteCpf),
          adotante_rg: adotanteRg.trim() || null,
          adotante_telefone: adotanteTelefone.trim(),
          adotante_email: adotanteEmail.trim() || null,
          adotante_endereco: adotanteEndereco.trim(),
          adotante_bairro: adotanteBairro.trim() || null,
          adotante_cidade: adotanteCidade.trim() || "Londrina - PR",
          local_adocao: localAdocao.trim() || null,
          observacoes: observacoes.trim() || null,
        }),
      });

      const data = (await response.json()) as { cao?: Cao; error?: string };
      if (!response.ok || !data.cao) {
        throw new Error(data.error || "Não foi possível registrar a adoção.");
      }

      onSaved(data.cao);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar dados do adotante."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adoption-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal-dialog" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <HeartHandshake size={20} color="#1b7a4e" aria-hidden="true" />
            <h2 id="adoption-modal-heading" className="modal-title">
              {existente
                ? "Dados do Adotante"
                : "Registrar Adoção — Dados do Adotante"}
            </h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar formulário de adoção"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="story-modal-body">
            {/* Resumo do animal adotado */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "12px 14px",
                borderRadius: 12,
                background: "#f4f6fb",
                border: "1px solid #dfe3ee",
                marginBottom: 18,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={cao.foto_url}
                alt={nomeAnimal}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 10,
                  objectFit: "cover",
                  flexShrink: 0,
                  background: "#e2e8f0",
                }}
              />
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: "block", fontSize: 15, color: "#1d1c3e" }}>
                  {nomeAnimal}
                </strong>
                <span style={{ fontSize: 13, color: "#4c5166" }}>
                  {especie} • {cao.sexo} • Porte {cao.porte} • {cao.idade} •{" "}
                  {cao.localizacao}
                </span>
              </div>
            </div>

            {error && (
              <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-grid">
              <div className="form-field full-width">
                <label htmlFor="adotante-nome" className="form-label">
                  Nome Completo do Adotante *
                </label>
                <input
                  id="adotante-nome"
                  type="text"
                  className="form-input"
                  placeholder="Nome completo do responsável pela adoção"
                  value={adotanteNome}
                  onChange={(e) => setAdotanteNome(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="adotante-cpf" className="form-label">
                  CPF *
                </label>
                <input
                  id="adotante-cpf"
                  type="text"
                  inputMode="numeric"
                  maxLength={14}
                  className="form-input"
                  placeholder="000.000.000-00"
                  value={adotanteCpf}
                  onChange={(e) => setAdotanteCpf(formatarCpf(e.target.value))}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="adotante-rg" className="form-label">
                  RG <span className="form-label-optional">(opcional)</span>
                </label>
                <input
                  id="adotante-rg"
                  type="text"
                  className="form-input"
                  placeholder="Número do RG"
                  value={adotanteRg}
                  onChange={(e) => setAdotanteRg(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="adotante-telefone" className="form-label">
                  Telefone / WhatsApp *
                </label>
                <input
                  id="adotante-telefone"
                  type="tel"
                  className="form-input"
                  placeholder="(43) 99999-9999"
                  value={adotanteTelefone}
                  onChange={(e) =>
                    setAdotanteTelefone(formatarTelefone(e.target.value))
                  }
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="adotante-email" className="form-label">
                  E-mail <span className="form-label-optional">(opcional)</span>
                </label>
                <input
                  id="adotante-email"
                  type="email"
                  className="form-input"
                  placeholder="adotante@email.com"
                  value={adotanteEmail}
                  onChange={(e) => setAdotanteEmail(e.target.value)}
                />
              </div>

              <div className="form-field full-width">
                <label htmlFor="adotante-endereco" className="form-label">
                  Endereço (Rua, Número e Complemento) *
                </label>
                <input
                  id="adotante-endereco"
                  type="text"
                  className="form-input"
                  placeholder="Ex.: Rua Paraná, 450, Apto 12"
                  value={adotanteEndereco}
                  onChange={(e) => setAdotanteEndereco(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="adotante-bairro" className="form-label">
                  Bairro
                </label>
                <input
                  id="adotante-bairro"
                  type="text"
                  className="form-input"
                  placeholder="Ex.: Centro, Gleba Palhano..."
                  value={adotanteBairro}
                  onChange={(e) => setAdotanteBairro(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="adotante-cidade" className="form-label">
                  Cidade / UF
                </label>
                <input
                  id="adotante-cidade"
                  type="text"
                  className="form-input"
                  value={adotanteCidade}
                  onChange={(e) => setAdotanteCidade(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="adocao-data" className="form-label">
                  Data da Adoção *
                </label>
                <input
                  id="adocao-data"
                  type="date"
                  className="form-input"
                  value={dataAdocao}
                  onChange={(e) => setDataAdocao(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="adocao-local" className="form-label">
                  Local / Evento da Adoção
                </label>
                <input
                  id="adocao-local"
                  type="text"
                  className="form-input"
                  placeholder="Ex.: Feira Viva o Centro, Abrigo Municipal..."
                  value={localAdocao}
                  onChange={(e) => setLocalAdocao(e.target.value)}
                />
              </div>

              {locaisSugeridos.length > 0 && (
                <div className="form-field full-width" style={{ marginTop: -8 }}>
                  <div className="suggestion-chips">
                    {locaisSugeridos.map((local) => (
                      <button
                        key={local}
                        type="button"
                        className={`suggestion-chip ${
                          localAdocao.trim().toLowerCase() ===
                          local.toLowerCase()
                            ? "is-active"
                            : ""
                        }`}
                        onClick={() => setLocalAdocao(local)}
                      >
                        {local}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="form-field full-width">
                <label htmlFor="adocao-obs" className="form-label">
                  Observações / Termo de Responsabilidade{" "}
                  <span className="form-label-optional">(opcional)</span>
                </label>
                <textarea
                  id="adocao-obs"
                  className="form-textarea"
                  rows={3}
                  placeholder="Ex.: Termo nº 123/2026 assinado, animal castrado e vacinado, acompanhamento agendado..."
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-adopt"
              disabled={saving}
              id="adoption-save-btn"
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  {existente
                    ? "Salvar Dados do Adotante"
                    : "Confirmar Adoção e Salvar"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
