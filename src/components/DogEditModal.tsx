"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  Camera,
  Cat,
  Dog,
  Loader2,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import {
  prepareImageForUpload,
  type PreparedImagePayload,
} from "@/lib/image-client";
import {
  calcularPortePorPeso,
  ESPECIES_VALIDAS,
  obterEspecie,
  PORTES_VALIDOS,
  SEXOS_VALIDOS,
  type Cao,
  type EspecieAnimal,
  type PorteCao,
  type SexoCao,
  type StatusCao,
} from "@/types/cao";

interface DogEditModalProps {
  cao: Cao;
  locaisSugeridos: string[];
  onClose: () => void;
  onUpdated: (caoAtualizado: Cao) => void;
}

export function DogEditModal({
  cao,
  locaisSugeridos,
  onClose,
  onUpdated,
}: DogEditModalProps) {
  const [especie, setEspecie] = useState<EspecieAnimal>(
    obterEspecie(cao.especie)
  );
  const [nome, setNome] = useState(cao.nome ?? "");
  const [sexo, setSexo] = useState<SexoCao>(cao.sexo);
  const [idade, setIdade] = useState(cao.idade);
  const [peso, setPeso] = useState(String(cao.peso_aproximado));
  const [porte, setPorte] = useState<PorteCao>(cao.porte);
  const [porteManual, setPorteManual] = useState(false);
  const [localizacao, setLocalizacao] = useState(cao.localizacao);
  const [historia, setHistoria] = useState(cao.historia);
  const [status, setStatus] = useState<StatusCao>(cao.status);
  const [novaFoto, setNovaFoto] = useState<PreparedImagePayload | null>(null);
  const [preparandoFoto, setPreparandoFoto] = useState(false);

  const [saving, setSaving] = useState(false);
  const [refining, setRefining] = useState(false);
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

  function handleEspecieChange(novaEspecie: EspecieAnimal) {
    setEspecie(novaEspecie);
    const parsed = Number(peso.replace(",", "."));
    if (!porteManual && Number.isFinite(parsed) && parsed > 0) {
      setPorte(calcularPortePorPeso(parsed, novaEspecie));
    }
  }

  function handlePesoChange(value: string) {
    setPeso(value);
    const parsed = Number(value.replace(",", "."));
    if (!porteManual && Number.isFinite(parsed) && parsed > 0) {
      setPorte(calcularPortePorPeso(parsed, especie));
    }
  }

  async function handleFotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setPreparandoFoto(true);
    try {
      const prepared = await prepareImageForUpload(file);
      setNovaFoto(prepared);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao preparar a nova foto."
      );
    } finally {
      setPreparandoFoto(false);
      event.target.value = "";
    }
  }

  async function handleRefinarHistoria() {
    if (historia.trim().length < 8) {
      setError("Escreva ao menos alguns tópicos antes de refinar com a IA.");
      return;
    }
    setError(null);
    setRefining(true);
    try {
      const response = await fetch("/api/refinar-historia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rascunho: historia,
          especie,
          nome,
          sexo,
          idade,
          porte,
          localizacao,
        }),
      });
      const data = (await response.json()) as {
        historia?: string;
        error?: string;
      };
      if (!response.ok || !data.historia) {
        throw new Error(data.error || "Não foi possível refinar o texto.");
      }
      setHistoria(data.historia);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao refinar história com IA."
      );
    } finally {
      setRefining(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setError(null);
    const pesoNum = Number(peso.replace(",", "."));
    if (!Number.isFinite(pesoNum) || pesoNum <= 0) {
      setError("Informe um peso aproximado válido em kg.");
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        especie,
        nome: nome.trim() || null,
        sexo,
        idade: idade.trim(),
        peso_aproximado: pesoNum,
        porte,
        localizacao: localizacao.trim(),
        historia: historia.trim(),
        status,
      };
      if (novaFoto) {
        payload.fotoBase64 = novaFoto.base64;
        payload.fotoMimeType = novaFoto.mimeType;
      }

      const response = await fetch(`/api/admin/caes/${cao.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as { cao?: Cao; error?: string };
      if (!response.ok || !data.cao) {
        throw new Error(data.error || "Erro ao salvar alterações.");
      }

      onUpdated(data.cao);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar alterações."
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
      aria-labelledby="edit-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal-dialog">
        <div className="modal-header">
          <h2 id="edit-modal-heading" className="modal-title">
            Editar cadastro
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar edição"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="story-modal-body">
            {error && (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-grid">
              <div className="form-field full-width">
                <span className="form-label">Fotografia do animal</span>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    flexWrap: "wrap",
                  }}
                >
                  <div
                    style={{
                      width: 84,
                      height: 84,
                      borderRadius: 12,
                      overflow: "hidden",
                      border: "1px solid var(--border, #e2e8f0)",
                      background: "#f1f5f9",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={novaFoto ? novaFoto.dataUrl : cao.foto_url}
                      alt={nome || "Foto do animal"}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      }}
                    />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <label
                        htmlFor="edit-foto-input"
                        className="btn btn-secondary btn-sm"
                        style={{ cursor: preparandoFoto || saving ? "not-allowed" : "pointer" }}
                      >
                        {preparandoFoto ? (
                          <>
                            <Loader2 size={14} className="spin" />
                            Preparando foto...
                          </>
                        ) : (
                          <>
                            <Camera size={14} />
                            {novaFoto ? "Escolher outra foto" : "Trocar foto"}
                          </>
                        )}
                      </label>
                      <input
                        id="edit-foto-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFotoChange}
                        disabled={preparandoFoto || saving}
                        style={{ display: "none" }}
                      />
                      {novaFoto && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setNovaFoto(null)}
                          disabled={saving}
                        >
                          Cancelar troca
                        </button>
                      )}
                    </div>
                    <span style={{ fontSize: 12, color: "#64748b" }}>
                      {novaFoto
                        ? "Nova foto selecionada — clique em Salvar alterações para enviar ao Cloudinary."
                        : "Envie uma nova foto (JPG, PNG ou WebP) para atualizar a imagem deste animal."}
                    </span>
                  </div>
                </div>
              </div>

              <div className="form-field full-width">
                <span className="form-label">Espécie</span>
                <div className="segmented-group">
                  {ESPECIES_VALIDAS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`segmented-option ${
                        especie === item ? "is-active" : ""
                      }`}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                      }}
                      onClick={() => handleEspecieChange(item)}
                    >
                      {item === "Gato" ? (
                        <Cat size={15} aria-hidden="true" />
                      ) : (
                        <Dog size={15} aria-hidden="true" />
                      )}
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="edit-nome" className="form-label">
                  Nome
                  <span className="form-label-optional">(opcional)</span>
                </label>
                <input
                  id="edit-nome"
                  type="text"
                  className="form-input"
                  placeholder="Vazio = Aguardando um nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="edit-idade" className="form-label">
                  Idade
                </label>
                <input
                  id="edit-idade"
                  type="text"
                  className="form-input"
                  placeholder="Ex: 2 anos, 6 meses"
                  value={idade}
                  onChange={(e) => setIdade(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <span className="form-label">Sexo</span>
                <div className="segmented-group">
                  {SEXOS_VALIDOS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`segmented-option ${
                        sexo === item ? "is-active" : ""
                      }`}
                      onClick={() => setSexo(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-field">
                <span className="form-label">Status</span>
                <div className="segmented-group">
                  <button
                    type="button"
                    className={`segmented-option ${
                      status === "disponivel" ? "is-active" : ""
                    }`}
                    onClick={() => setStatus("disponivel")}
                  >
                    Disponível
                  </button>
                  <button
                    type="button"
                    className={`segmented-option ${
                      status === "adotado" ? "is-active" : ""
                    }`}
                    onClick={() => setStatus("adotado")}
                  >
                    Adotado
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="edit-peso" className="form-label">
                  Peso aproximado (kg)
                </label>
                <input
                  id="edit-peso"
                  type="number"
                  step="0.1"
                  min="0.2"
                  max="120"
                  className="form-input"
                  value={peso}
                  onChange={(e) => handlePesoChange(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <span className="form-label">Porte</span>
                <div className="segmented-group">
                  {PORTES_VALIDOS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`segmented-option ${
                        porte === item ? "is-active" : ""
                      }`}
                      onClick={() => {
                        setPorte(item);
                        setPorteManual(true);
                      }}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-field full-width">
                <label htmlFor="edit-localizacao" className="form-label">
                  Local onde está
                </label>
                <input
                  id="edit-localizacao"
                  type="text"
                  className="form-input"
                  value={localizacao}
                  onChange={(e) => setLocalizacao(e.target.value)}
                  required
                />
                {locaisSugeridos.length > 0 && (
                  <div className="suggestion-chips">
                    {locaisSugeridos.map((local) => (
                      <button
                        key={local}
                        type="button"
                        className={`suggestion-chip ${
                          localizacao.trim().toLowerCase() ===
                          local.toLowerCase()
                            ? "is-active"
                            : ""
                        }`}
                        onClick={() => setLocalizacao(local)}
                      >
                        {local}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-field full-width">
                <div className="form-label-row">
                  <label htmlFor="edit-historia" className="form-label">
                    História
                  </label>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleRefinarHistoria}
                    disabled={refining || historia.trim().length < 8}
                  >
                    {refining ? (
                      <>
                        <Loader2 size={14} className="spin" />
                        Refinando...
                      </>
                    ) : (
                      <>
                        <Sparkles size={14} />
                        Refinar texto com IA
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  id="edit-historia"
                  className="form-textarea"
                  value={historia}
                  onChange={(e) => setHistoria(e.target.value)}
                  required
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
              className="btn btn-primary"
              disabled={saving}
              id="edit-save-btn"
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Save size={16} />
                  Salvar alterações
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
