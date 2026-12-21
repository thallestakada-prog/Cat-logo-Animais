"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  MapPin,
  Upload,
  X,
} from "lucide-react";
import { EspecieIcon } from "@/components/EspecieIcon";
import type {
  AnalisePdfEquinosResultado,
  EquinoExtraidoPdf,
} from "@/lib/pdf-equinos";
import { formatarPeso, type Cao } from "@/types/cao";

interface AnalisePdfApiResponse extends AnalisePdfEquinosResultado {
  ja_cadastrados: number;
  error?: string;
}

interface ImportPdfEquinosModalProps {
  onClose: () => void;
  onImported: (novosCaes: Cao[]) => void;
}

export function ImportPdfEquinosModal({
  onClose,
  onImported,
}: ImportPdfEquinosModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [arquivoNome, setArquivoNome] = useState("");
  const [analisando, setAnalisando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [analise, setAnalise] = useState<AnalisePdfApiResponse | null>(null);

  // Seleção individual de animais e localização padrão
  const [selecionados, setSelecionados] = useState<Set<number>>(new Set());
  const [localizacaoPadrao, setLocalizacaoPadrao] = useState(
    "CMTU Londrina — Pátio de Equinos"
  );

  // Progresso da publicação item a item
  const [importando, setImportando] = useState(false);
  const [atualIndex, setAtualIndex] = useState(0);
  const [atualNome, setAtualNome] = useState("");
  const [totalImportar, setTotalImportar] = useState(0);
  const [publicados, setPublicados] = useState<Cao[]>([]);
  const [ignoradosExistentes, setIgnoradosExistentes] = useState(0);
  const [concluido, setConcluido] = useState(false);

  const ocupado = analisando || importando;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !ocupado) onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [ocupado, onClose]);

  async function lerJsonSeguro<T>(response: Response): Promise<T> {
    const text = await response.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      if (response.status === 413 || text.includes("Request Entity Too Large")) {
        throw new Error(
          "O PDF excedeu o limite de envio direto. Tente novamente (arquivos até 10 MB são suportados)."
        );
      }
      throw new Error(
        text.trim().slice(0, 180) ||
          `Erro inesperado do servidor (HTTP ${response.status}).`
      );
    }
  }

  async function handleFileSelect(file: File) {
    setErro(null);
    setAnalise(null);
    setConcluido(false);
    setPublicados([]);
    setIgnoradosExistentes(0);
    setArquivoNome(file.name);

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setErro("Envie um arquivo no formato PDF (.pdf).");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErro("O arquivo PDF tem mais de 10 MB. Comprima o PDF e tente novamente.");
      return;
    }

    try {
      setAnalisando(true);
      let res: Response;

      if (file.size <= 3.8 * 1024 * 1024) {
        const formData = new FormData();
        formData.append("file", file);
        res = await fetch("/api/admin/caes/importar-pdf/analisar", {
          method: "POST",
          body: formData,
        });
      } else {
        // Upload direto assinado ao Cloudinary para PDFs de 3,8 MB a 10 MB
        const signRes = await fetch("/api/admin/adocoes/assinar-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mimeType: "application/pdf" }),
        });
        const signData = await lerJsonSeguro<{
          configured?: boolean;
          uploadUrl?: string;
          apiKey?: string;
          timestamp?: string;
          folder?: string;
          publicId?: string;
          resourceType?: "image" | "raw";
          signature?: string;
          error?: string;
        }>(signRes);

        if (!signRes.ok || !signData.configured || !signData.uploadUrl) {
          throw new Error(
            signData.error ||
              "PDF acima de 3,8 MB requer Cloudinary configurado. Comprima o PDF para menos de 3,8 MB."
          );
        }

        const cloudForm = new FormData();
        cloudForm.append("file", file, file.name);
        cloudForm.append("api_key", signData.apiKey || "");
        cloudForm.append("timestamp", signData.timestamp || "");
        cloudForm.append("folder", signData.folder || "");
        cloudForm.append("public_id", signData.publicId || "");
        cloudForm.append("signature", signData.signature || "");

        const cloudRes = await fetch(signData.uploadUrl, {
          method: "POST",
          body: cloudForm,
        });
        const cloudJson = await lerJsonSeguro<{
          secure_url?: string;
          public_id?: string;
          error?: { message?: string };
        }>(cloudRes);

        if (!cloudRes.ok || !cloudJson.secure_url) {
          throw new Error(
            cloudJson.error?.message ||
              `Erro ao enviar PDF para a nuvem (HTTP ${cloudRes.status}).`
          );
        }

        res = await fetch("/api/admin/caes/importar-pdf/analisar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pdf_url: cloudJson.secure_url,
            publicId:
              cloudJson.public_id ||
              (signData.folder && signData.publicId
                ? `${signData.folder}/${signData.publicId}`
                : signData.publicId),
            resourceType: signData.resourceType || "raw",
          }),
        });
      }

      const json = await lerJsonSeguro<AnalisePdfApiResponse>(res);
      if (!res.ok) {
        throw new Error(json.error || "Não foi possível ler o PDF.");
      }

      setAnalise(json);

      // Seleciona automaticamente todos os disponíveis com foto que ainda não estão cadastrados
      const inicial = new Set<number>();
      for (const a of json.animais) {
        if (a.disponivel_pdf && a.tem_foto && !a.ja_cadastrado) {
          inicial.add(a.pagina);
        }
      }
      setSelecionados(inicial);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao analisar o PDF.");
    } finally {
      setAnalisando(false);
    }
  }

  function toggleSelecionado(animal: EquinoExtraidoPdf) {
    if (!animal.tem_foto || animal.ja_cadastrado) return;
    setSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(animal.pagina)) next.delete(animal.pagina);
      else next.add(animal.pagina);
      return next;
    });
  }

  async function iniciarImportacao() {
    if (!analise) return;
    const fila = analise.animais.filter(
      (a) => selecionados.has(a.pagina) && a.tem_foto && !a.ja_cadastrado
    );
    if (fila.length === 0) return;

    const localFinal = localizacaoPadrao.trim() || "CMTU Londrina";

    setErro(null);
    setImportando(true);
    setConcluido(false);
    setAtualIndex(0);
    setTotalImportar(fila.length);

    const criados: Cao[] = [];
    let jaExistentes = 0;

    try {
      for (let i = 0; i < fila.length; i++) {
        const item = fila[i];
        setAtualIndex(i + 1);
        setAtualNome(item.nome);

        const res = await fetch("/api/admin/caes/importar-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nome: item.nome,
            sexo: item.sexo,
            idade: item.idade,
            peso_aproximado: item.peso_aproximado,
            porte: item.porte,
            localizacao: localFinal,
            historia: item.historia_sugerida,
            microchip: item.microchip,
            foto_base64: item.foto_base64,
            foto_mime_type: item.foto_mime_type || "image/jpeg",
          }),
        });

        const json = await lerJsonSeguro<{
          cao?: Cao | null;
          ignorado_existente?: boolean;
          error?: string;
        }>(res);

        if (!res.ok) {
          throw new Error(
            json.error || `Erro ao cadastrar ${item.nome} (HTTP ${res.status}).`
          );
        }

        if (json.ignorado_existente) {
          jaExistentes += 1;
          setIgnoradosExistentes(jaExistentes);
        } else if (json.cao) {
          criados.push(json.cao);
          setPublicados([...criados]);
        }
      }

      setConcluido(true);
      if (criados.length > 0) {
        onImported(criados);
      }
    } catch (e) {
      setErro(
        e instanceof Error
          ? e.message
          : "Erro durante a importação. Os equinos anteriores já foram publicados — você pode tentar novamente sem duplicar."
      );
      if (criados.length > 0) {
        onImported(criados);
      }
    } finally {
      setImportando(false);
    }
  }

  const progressoPct =
    totalImportar > 0 ? Math.round((atualIndex / totalImportar) * 100) : 0;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-pdf-equinos-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget && !ocupado) onClose();
      }}
    >
      <div className="modal-dialog" style={{ maxWidth: 860 }}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <EspecieIcon especie="Equino" size={20} />
            <h2 id="import-pdf-equinos-heading" className="modal-title">
              Importar Equinos em Lote via PDF
            </h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={ocupado}
            aria-label="Fechar importação de equinos"
          >
            <X size={18} />
          </button>
        </div>

        <div className="story-modal-body" style={{ maxHeight: "74vh", overflowY: "auto" }}>
          {/* Área de upload */}
          {!importando && !concluido && (
            <div
              style={{
                padding: "18px 20px",
                borderRadius: 14,
                border: "2px dashed #93c5fd",
                background: "#eff6ff",
                textAlign: "center",
                marginBottom: 16,
              }}
            >
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFileSelect(f);
                  e.target.value = "";
                }}
              />
              <FileUp size={28} color="#1e40af" style={{ margin: "0 auto" }} />
              <p
                style={{
                  margin: "8px 0 4px",
                  fontSize: 14,
                  fontWeight: 700,
                  color: "#1e3a8a",
                }}
              >
                {arquivoNome
                  ? `Arquivo selecionado: ${arquivoNome}`
                  : "Selecione o PDF do Catálogo de Equinos"}
              </p>
              <p style={{ margin: 0, fontSize: 12.5, color: "#3b5998" }}>
                Extrai automaticamente as fotos, identificação, sexo, peso, porte e
                microchip de cada página e publica no catálogo (sem duplicar microchips já
                cadastrados).
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={analisando}
                onClick={() => inputRef.current?.click()}
                style={{ marginTop: 12 }}
              >
                {analisando ? (
                  <>
                    <Loader2 size={15} className="spin" />
                    Extraindo fotos e dados do PDF...
                  </>
                ) : (
                  <>
                    <FileUp size={15} />
                    {analise ? "Escolher outro PDF" : "Escolher arquivo PDF"}
                  </>
                )}
              </button>
            </div>
          )}

          {erro && (
            <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>
              <AlertCircle size={18} />
              <span>{erro}</span>
            </div>
          )}

          {/* Prévia dos equinos extraídos */}
          {analise && !concluido && (
            <div>
              {/* Resumo + Localização padrão */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: 10,
                  marginBottom: 14,
                }}
              >
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "#ecfdf5",
                    border: "1px solid #a7f3d0",
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#065f46" }}>
                    SELECIONADOS P/ PUBLICAR
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "#064e3b" }}>
                    {selecionados.size}
                  </div>
                </div>
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#475569" }}>
                    FICHAS NO PDF
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "#0f172a" }}>
                    {analise.resumo.total_encontrados}
                  </div>
                </div>
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "#fffbeb",
                    border: "1px solid #fde68a",
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#92400e" }}>
                    SEM FOTO / INDISPONÍVEIS
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#78350f", marginTop: 4 }}>
                    {analise.resumo.sem_foto} sem foto • {analise.resumo.indisponiveis}{" "}
                    indisp.
                  </div>
                </div>
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "#eff6ff",
                    border: "1px solid #bfdbfe",
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#1e40af" }}>
                    JÁ NO CATÁLOGO
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "#1e3a8a" }}>
                    {analise.ja_cadastrados}
                  </div>
                </div>
              </div>

              {!importando && (
                <div className="form-field" style={{ marginBottom: 14 }}>
                  <label htmlFor="pdf-equinos-local" className="form-label">
                    <MapPin size={13} style={{ display: "inline", marginRight: 4 }} />
                    Localização dos Equinos *
                  </label>
                  <input
                    id="pdf-equinos-local"
                    type="text"
                    className="form-input"
                    value={localizacaoPadrao}
                    onChange={(e) => setLocalizacaoPadrao(e.target.value)}
                    placeholder="Ex.: CMTU Londrina — Pátio de Equinos"
                  />
                </div>
              )}

              {/* Barra de progresso durante importação */}
              {importando && (
                <div
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    background: "#eff6ff",
                    border: "1px solid #bfdbfe",
                    marginBottom: 16,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 13,
                      fontWeight: 700,
                      color: "#1e3a8a",
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <Loader2 size={16} className="spin" />
                      Publicando {atualIndex} de {totalImportar}: {atualNome}...
                    </span>
                    <span>{progressoPct}%</span>
                  </div>
                  <div
                    style={{
                      height: 10,
                      borderRadius: 999,
                      background: "#dbeafe",
                      overflow: "hidden",
                      marginTop: 8,
                    }}
                  >
                    <div
                      style={{
                        width: `${progressoPct}%`,
                        height: "100%",
                        background: "#1d4ed8",
                        transition: "width 0.25s ease",
                      }}
                    />
                  </div>
                  <p style={{ margin: "8px 0 0", fontSize: 12, color: "#1e40af" }}>
                    Enviando foto para o Cloudinary e gravando no catálogo... Não feche esta
                    janela.
                  </p>
                </div>
              )}

              {/* Grade de cartões extraídos */}
              {!importando && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                    gap: 10,
                  }}
                >
                  {analise.animais.map((animal) => {
                    const marcado = selecionados.has(animal.pagina);
                    const bloqueado = !animal.tem_foto || Boolean(animal.ja_cadastrado);
                    return (
                      <div
                        key={animal.pagina}
                        onClick={() => toggleSelecionado(animal)}
                        style={{
                          display: "flex",
                          gap: 10,
                          padding: 10,
                          borderRadius: 12,
                          border: marcado
                            ? "2px solid #1b7a4e"
                            : "1px solid #e2e8f0",
                          background: bloqueado
                            ? "#f8fafc"
                            : marcado
                              ? "#f0fdf4"
                              : "#ffffff",
                          opacity: bloqueado ? 0.65 : 1,
                          cursor: bloqueado ? "not-allowed" : "pointer",
                        }}
                      >
                        <div
                          style={{
                            width: 62,
                            height: 76,
                            borderRadius: 8,
                            overflow: "hidden",
                            flexShrink: 0,
                            background: "#e2e8f0",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 10,
                            color: "#64748b",
                            textAlign: "center",
                          }}
                        >
                          {animal.foto_base64 ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={`data:image/jpeg;base64,${animal.foto_base64}`}
                              alt={animal.nome}
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                              }}
                            />
                          ) : (
                            <span>Sem foto</span>
                          )}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 4,
                            }}
                          >
                            <strong
                              style={{
                                fontSize: 12.5,
                                color: "#0f172a",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {animal.nome}
                            </strong>
                            <input
                              type="checkbox"
                              checked={marcado}
                              disabled={bloqueado}
                              onChange={() => toggleSelecionado(animal)}
                              onClick={(e) => e.stopPropagation()}
                            />
                          </div>
                          <div style={{ fontSize: 11.5, color: "#475569", marginTop: 2 }}>
                            {animal.sexo} • {formatarPeso(animal.peso_aproximado)} •{" "}
                            {animal.porte}
                          </div>
                          {animal.microchip && (
                            <div
                              style={{
                                fontSize: 10.5,
                                color: "#64748b",
                                fontFamily: "monospace",
                                marginTop: 2,
                              }}
                            >
                              Chip: {animal.microchip}
                            </div>
                          )}
                          <div style={{ marginTop: 4 }}>
                            {animal.ja_cadastrado ? (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: "2px 6px",
                                  borderRadius: 999,
                                  background: "#dbeafe",
                                  color: "#1e40af",
                                }}
                              >
                                Já cadastrado
                              </span>
                            ) : !animal.tem_foto ? (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: "2px 6px",
                                  borderRadius: 999,
                                  background: "#fef3c7",
                                  color: "#92400e",
                                }}
                              >
                                Foto em conferência
                              </span>
                            ) : !animal.disponivel_pdf ? (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: "2px 6px",
                                  borderRadius: 999,
                                  background: "#fee2e2",
                                  color: "#991b1b",
                                }}
                              >
                                Indisponível no PDF
                              </span>
                            ) : (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: "2px 6px",
                                  borderRadius: 999,
                                  background: "#dcfce7",
                                  color: "#166534",
                                }}
                              >
                                Pronto p/ publicar
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Conclusão */}
          {concluido && (
            <div
              style={{
                padding: 24,
                borderRadius: 14,
                background: "#ecfdf5",
                border: "1px solid #a7f3d0",
                textAlign: "center",
              }}
            >
              <CheckCircle2 size={44} color="#059669" style={{ margin: "0 auto" }} />
              <h3 style={{ margin: "10px 0 4px", fontSize: 17, color: "#064e3b" }}>
                Importação de Equinos concluída!
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, color: "#065f46" }}>
                <strong>{publicados.length}</strong> equino(s) publicados com foto e
                microchip no Catálogo de Adoção.
              </p>
              {ignoradosExistentes > 0 && (
                <p style={{ margin: "6px 0 0", fontSize: 12, color: "#047857" }}>
                  ({ignoradosExistentes} já estavam cadastrados e foram preservados.)
                </p>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          {concluido ? (
            <button type="button" className="btn btn-adopt" onClick={onClose}>
              <CheckCircle2 size={16} />
              Concluir e Ver no Catálogo
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={ocupado}
                onClick={onClose}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-adopt"
                disabled={ocupado || !analise || selecionados.size === 0}
                onClick={() => void iniciarImportacao()}
              >
                {importando ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    Publicando ({atualIndex}/{totalImportar})...
                  </>
                ) : (
                  <>
                    <Upload size={16} />
                    {analise
                      ? `Publicar ${selecionados.size} Equino(s) no Catálogo`
                      : "Publicar Equinos"}
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
