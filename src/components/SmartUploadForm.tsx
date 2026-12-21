"use client";

import {
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type ChangeEvent,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { EspecieIcon } from "@/components/EspecieIcon";
import {
  prepareImageForUpload,
  type PreparedImagePayload,
} from "@/lib/image-client";
import {
  calcularPortePorPeso,
  ESPECIES_VALIDAS,
  PORTES_VALIDOS,
  SEXOS_VALIDOS,
  type Cao,
  type EspecieAnimal,
  type PorteCao,
  type ProcessamentoAnimalResultado,
  type SexoCao,
} from "@/types/cao";

interface SmartUploadFormProps {
  locaisSugeridos: string[];
  onCreated: (novoCao: Cao) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

export function SmartUploadForm({
  locaisSugeridos,
  onCreated,
  onNotify,
}: SmartUploadFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [originalImage, setOriginalImage] =
    useState<PreparedImagePayload | null>(null);
  const [treatedImage, setTreatedImage] = useState<{
    base64: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [usarOriginal, setUsarOriginal] = useState(false);

  const [processingAI, setProcessingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiWarnings, setAiWarnings] = useState<string[]>([]);
  const [biometricNote, setBiometricNote] = useState<string | null>(null);

  // Campos editáveis do formulário
  const [especie, setEspecie] = useState<EspecieAnimal>("Cachorro");
  const [nome, setNome] = useState("");
  const [sexo, setSexo] = useState<SexoCao>("Macho");
  const [idade, setIdade] = useState("");
  const [peso, setPeso] = useState("");
  const [porte, setPorte] = useState<PorteCao>("Médio");
  const [porteManual, setPorteManual] = useState(false);
  const [localizacao, setLocalizacao] = useState("");
  const [historia, setHistoria] = useState("");
  const [historiaAnterior, setHistoriaAnterior] = useState<string | null>(null);

  const [refiningStory, setRefiningStory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function executarProcessamentoIA(payload: PreparedImagePayload) {
    setProcessingAI(true);
    setAiError(null);
    setAiWarnings([]);
    setBiometricNote(null);

    try {
      const response = await fetch("/api/processar-animal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: payload.base64,
          mimeType: payload.mimeType,
        }),
      });

      const data = (await response.json()) as ProcessamentoAnimalResultado & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          data.error || "Não foi possível processar a imagem com o Gemini."
        );
      }

      const avisos: string[] = [];

      if (data.fotoTratadaBase64 && data.fotoTratadaMimeType) {
        setTreatedImage({
          base64: data.fotoTratadaBase64,
          mimeType: data.fotoTratadaMimeType,
          dataUrl: `data:${data.fotoTratadaMimeType};base64,${data.fotoTratadaBase64}`,
        });
        setUsarOriginal(false);
      } else {
        setTreatedImage(null);
        setUsarOriginal(true);
        if (data.avisoFoto) avisos.push(data.avisoFoto);
      }

      const especieDetectada = data.especie ?? especie;
      if (data.especie) {
        setEspecie(data.especie);
      }

      if (typeof data.pesoAproximado === "number" && data.pesoAproximado > 0) {
        setPeso(String(data.pesoAproximado));
        const porteSugerido =
          data.porte ??
          calcularPortePorPeso(data.pesoAproximado, especieDetectada);
        setPorte(porteSugerido);
        setPorteManual(false);
        setBiometricNote(
          data.justificativaBiometrica ||
            `Estimativa automática (${especieDetectada}): ${data.pesoAproximado} kg (${porteSugerido})`
        );
      } else if (data.avisoBiometria) {
        avisos.push(data.avisoBiometria);
      }

      setAiWarnings(avisos);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erro ao processar a foto pela IA.";
      setAiError(message);
      setTreatedImage(null);
      setUsarOriginal(true);
    } finally {
      setProcessingAI(false);
    }
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setFormError(null);
    setAiError(null);

    try {
      const prepared = await prepareImageForUpload(file);
      setOriginalImage(prepared);
      setTreatedImage(null);
      setUsarOriginal(false);
      await executarProcessamentoIA(prepared);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar a imagem selecionada."
      );
    }
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    void handleFileSelected(file);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    void handleFileSelected(file);
  }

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

  async function handleRefinarHistoria() {
    if (historia.trim().length < 8) {
      setFormError(
        "Escreva ao menos alguns tópicos sobre o animal antes de refinar com a IA."
      );
      return;
    }

    setFormError(null);
    setRefiningStory(true);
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
        throw new Error(data.error || "Não foi possível refinar a história.");
      }

      setHistoriaAnterior(historia);
      setHistoria(data.historia);
      onNotify("História refinada com sucesso pela IA.");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao refinar o texto com IA.";
      setFormError(msg);
    } finally {
      setRefiningStory(false);
    }
  }

  function resetForm() {
    setOriginalImage(null);
    setTreatedImage(null);
    setUsarOriginal(false);
    setAiError(null);
    setAiWarnings([]);
    setBiometricNote(null);
    setEspecie("Cachorro");
    setNome("");
    setSexo("Macho");
    setIdade("");
    setPeso("");
    setPorte("Médio");
    setPorteManual(false);
    setLocalizacao("");
    setHistoria("");
    setHistoriaAnterior(null);
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const imagemEscolhida =
      !usarOriginal && treatedImage ? treatedImage : originalImage;

    if (!imagemEscolhida) {
      setFormError("Envie uma fotografia do animal antes de publicar.");
      return;
    }

    const pesoNum = Number(peso.replace(",", "."));
    if (!Number.isFinite(pesoNum) || pesoNum <= 0) {
      setFormError("Informe um peso aproximado válido em kg.");
      return;
    }

    if (!idade.trim()) {
      setFormError("Informe a idade aproximada do animal.");
      return;
    }

    if (!localizacao.trim()) {
      setFormError("Informe o local onde o animal se encontra.");
      return;
    }

    if (!historia.trim()) {
      setFormError("Escreva a história do animal para a vitrine.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/caes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          especie,
          nome: nome.trim() || null,
          sexo,
          idade: idade.trim(),
          peso_aproximado: pesoNum,
          porte,
          localizacao: localizacao.trim(),
          historia: historia.trim(),
          fotoBase64: imagemEscolhida.base64,
          fotoMimeType: imagemEscolhida.mimeType,
        }),
      });

      const data = (await response.json()) as { cao?: Cao; error?: string };

      if (!response.ok || !data.cao) {
        throw new Error(data.error || "Não foi possível publicar o cadastro.");
      }

      onCreated(data.cao);
      onNotify(
        `${especie} cadastrado e publicado na vitrine com sucesso!`
      );
      resetForm();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao salvar cadastro.";
      setFormError(msg);
      onNotify(msg, true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel-card" aria-labelledby="cadastro-inteligente-title">
      <div className="panel-header">
        <div>
          <h2 id="cadastro-inteligente-title" className="panel-title">
            Cadastro Inteligente com IA (Cães, Gatos e Equinos)
          </h2>
          <p className="panel-subtitle">
            Envie a foto do cachorro ou gato para gerar o retrato em estúdio
            minimalista e identificar automaticamente espécie, peso e porte.
          </p>
        </div>

        {originalImage && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={resetForm}
            disabled={processingAI || saving}
          >
            Limpar cadastro
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={handleInputChange}
        id="dog-photo-file-input"
      />

      {!originalImage ? (
        <div
          className={`dropzone ${isDragging ? "is-dragging" : ""}`}
          role="button"
          tabIndex={0}
          aria-label="Arraste a foto do cão ou gato ou clique para selecionar"
          id="dog-photo-dropzone"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <div className="dropzone-icon" aria-hidden="true">
            <UploadCloud size={26} />
          </div>
          <p className="dropzone-title">
            Arraste a foto do cachorro ou gato aqui ou clique para escolher
          </p>
          <p className="dropzone-hint">
            JPG, PNG ou WebP até 10 MB. A IA tratará o cenário preservando
            rigorosamente as características do animal e estimará espécie, peso
            e porte automaticamente.
          </p>
        </div>
      ) : (
        <>
          <div className="photo-actions-bar">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={processingAI || saving}
              >
                <ImagePlus size={15} />
                Trocar foto
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => executarProcessamentoIA(originalImage)}
                disabled={processingAI || saving}
                id="redo-ai-treatment-btn"
              >
                <RefreshCw
                  size={15}
                  className={processingAI ? "spin" : undefined}
                />
                {processingAI ? "Processando..." : "Refazer tratamento"}
              </button>
            </div>

            {treatedImage && (
              <div
                className="filter-pills"
                role="group"
                aria-label="Foto para publicação"
              >
                <button
                  type="button"
                  className={`filter-pill ${!usarOriginal ? "is-active" : ""}`}
                  onClick={() => setUsarOriginal(false)}
                >
                  Publicar foto IA
                </button>
                <button
                  type="button"
                  className={`filter-pill ${usarOriginal ? "is-active" : ""}`}
                  onClick={() => setUsarOriginal(true)}
                >
                  Usar original
                </button>
              </div>
            )}
          </div>

          <div className="comparison-grid">
            <div
              className={`photo-preview-card ${
                usarOriginal || !treatedImage ? "is-selected" : ""
              }`}
            >
              <div className="photo-preview-header">
                <span className="photo-preview-label">Foto original</span>
                {(usarOriginal || !treatedImage) && (
                  <span className="inline-badge disponivel">
                    <CheckCircle2 size={12} /> Selecionada
                  </span>
                )}
              </div>
              <div className="photo-preview-frame">
                <img
                  src={originalImage.dataUrl}
                  alt="Foto original enviada do animal"
                />
              </div>
            </div>

            <div
              className={`photo-preview-card ${
                !usarOriginal && treatedImage ? "is-selected" : ""
              }`}
            >
              <div className="photo-preview-header">
                <span className="photo-preview-label">
                  <Wand2 size={14} /> Foto tratada pela IA (estúdio)
                </span>
                {!usarOriginal && treatedImage && (
                  <span className="inline-badge disponivel">
                    <CheckCircle2 size={12} /> Selecionada
                  </span>
                )}
              </div>
              <div className="photo-preview-frame">
                {processingAI ? (
                  <div className="ai-processing-overlay" aria-live="polite">
                    <Loader2 size={28} className="spin" color="#1d1c3e" />
                    <strong>Tratando imagem e analisando animal...</strong>
                    <p>
                      O Gemini está preparando o fundo claro de estúdio e
                      estimando espécie, peso e porte em paralelo.
                    </p>
                  </div>
                ) : treatedImage ? (
                  <img
                    src={treatedImage.dataUrl}
                    alt="Foto tratada pela IA em cenário de estúdio minimalista"
                  />
                ) : (
                  <div className="ai-processing-overlay">
                    <AlertCircle size={24} color="#867e73" />
                    <p>
                      Não foi possível gerar a versão tratada. Você pode clicar
                      em <strong>Refazer tratamento</strong> ou publicar com a
                      foto original.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {aiError && (
        <div
          className="alert alert-error"
          role="alert"
          style={{ marginTop: 14, marginBottom: 18 }}
        >
          <AlertCircle size={18} />
          <span>{aiError}</span>
        </div>
      )}

      {aiWarnings.length > 0 && (
        <div
          className="alert alert-warning"
          role="status"
          style={{ marginTop: 14, marginBottom: 18 }}
        >
          <AlertCircle size={18} />
          <div>
            {aiWarnings.map((aviso, index) => (
              <p key={index}>{aviso}</p>
            ))}
          </div>
        </div>
      )}

      {formError && (
        <div
          className="alert alert-error"
          role="alert"
          style={{ marginTop: 14, marginBottom: 18 }}
        >
          <AlertCircle size={18} />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ marginTop: 22 }}>
        <div className="form-grid">
          <div className="form-field full-width">
            <span className="form-label">Espécie *</span>
            <div className="segmented-group" role="group" aria-label="Espécie">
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
                  id={`cad-especie-${item.toLowerCase()}`}
                >
                  <EspecieIcon especie={item} size={16} />
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="cad-nome" className="form-label">
              Nome
              <span className="form-label-optional">(opcional)</span>
            </label>
            <input
              id="cad-nome"
              type="text"
              className="form-input"
              placeholder="Deixe vazio para exibir 'Aguardando um nome'"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="cad-idade" className="form-label">
              Idade *
            </label>
            <input
              id="cad-idade"
              type="text"
              className="form-input"
              placeholder="Ex: 2 anos, 6 meses, Filhote"
              value={idade}
              onChange={(e) => setIdade(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <span className="form-label">Sexo *</span>
            <div className="segmented-group" role="group" aria-label="Sexo">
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
            <div className="form-label-row">
              <label htmlFor="cad-peso" className="form-label">
                Peso aproximado (kg) *
              </label>
              {processingAI && (
                <span className="form-help">Estimando via IA...</span>
              )}
            </div>
            <input
              id="cad-peso"
              type="number"
              step="0.1"
              min="0.2"
              max="1500"
              className="form-input"
              placeholder={
                especie === "Equino"
                  ? "Ex: 380"
                  : especie === "Gato"
                    ? "Ex: 3.8"
                    : "Ex: 12.5"
              }
              value={peso}
              onChange={(e) => handlePesoChange(e.target.value)}
              required
            />
            {biometricNote && (
              <span className="biometric-note">
                <Sparkles size={13} />
                {biometricNote}
              </span>
            )}
          </div>

          <div className="form-field full-width">
            <div className="form-label-row">
              <span className="form-label">Porte *</span>
              <span className="form-help">
                Calculado automaticamente pelo peso e espécie (ou selecione
                manualmente)
              </span>
            </div>
            <div className="segmented-group" role="group" aria-label="Porte">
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
            <label htmlFor="cad-localizacao" className="form-label">
              Local onde está *
            </label>
            <input
              id="cad-localizacao"
              type="text"
              list="locais-cadastrados-datalist"
              className="form-input"
              placeholder="Ex: Abrigo Municipal, Feira Viva o Centro, Lar Temporário"
              value={localizacao}
              onChange={(e) => setLocalizacao(e.target.value)}
              required
            />
            <datalist id="locais-cadastrados-datalist">
              {locaisSugeridos.map((local) => (
                <option key={local} value={local} />
              ))}
            </datalist>

            {locaisSugeridos.length > 0 && (
              <div
                className="suggestion-chips"
                aria-label="Sugestões rápidas de local"
              >
                {locaisSugeridos.map((local) => (
                  <button
                    key={local}
                    type="button"
                    className={`suggestion-chip ${
                      localizacao.trim().toLowerCase() === local.toLowerCase()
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
              <label htmlFor="cad-historia" className="form-label">
                História *
              </label>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {historiaAnterior !== null && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setHistoria(historiaAnterior);
                      setHistoriaAnterior(null);
                    }}
                    disabled={refiningStory}
                  >
                    <RotateCcw size={14} />
                    Desfazer refino
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleRefinarHistoria}
                  disabled={refiningStory || historia.trim().length < 8}
                  id="refine-story-ai-btn"
                >
                  {refiningStory ? (
                    <>
                      <Loader2 size={14} className="spin" />
                      Refinando texto...
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      Refinar texto com IA
                    </>
                  )}
                </button>
              </div>
            </div>

            <textarea
              id="cad-historia"
              className="form-textarea"
              placeholder="Escreva a história ou coloque tópicos rápidos (ex: resgatado na chuva, carinhoso, castrado, usa caixa de areia) e clique em 'Refinar texto com IA'..."
              value={historia}
              onChange={(e) => setHistoria(e.target.value)}
              required
            />
          </div>
        </div>

        <div
          style={{
            marginTop: 24,
            display: "flex",
            justifyContent: "flex-end",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <button
            type="submit"
            className="btn btn-adopt"
            style={{ height: 46, padding: "0 24px" }}
            disabled={saving || processingAI || !originalImage}
            id="publish-dog-btn"
          >
            {saving ? (
              <>
                <Loader2 size={17} className="spin" />
                Enviando foto e salvando...
              </>
            ) : (
              <>
                <Save size={17} />
                Salvar e publicar na vitrine
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
