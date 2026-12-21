"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileUp,
  HeartHandshake,
  Loader2,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { prepareImageForUpload } from "@/lib/image-client";
import {
  ADOCAO_HOSPITAL_NOME,
  formatarCpf,
  formatarTelefone,
  isAdocaoHospital,
  obterEspecie,
  obterNomeExibicao,
  somenteDigitos,
  validarCpf,
  type Cao,
  type TermoAdocaoExtraido,
} from "@/types/cao";

interface AdoptionModalProps {
  cao: Cao;
  locaisSugeridos: string[];
  onClose: () => void;
  onSaved: (caoAtualizado: Cao, mensagemCustom?: string) => void;
}

function hojeIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function base64ParaBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function AdoptionModal({
  cao,
  locaisSugeridos,
  onClose,
  onSaved,
}: AdoptionModalProps) {
  const existente = cao.adocao ?? null;
  const existenteHospital = isAdocaoHospital(existente);
  const { texto: nomeAnimal } = obterNomeExibicao(cao.nome);
  const especie = obterEspecie(cao.especie);

  const [adocaoHospital, setAdocaoHospital] = useState(existenteHospital);
  const [dataAdocao, setDataAdocao] = useState(
    existente?.data_adocao?.slice(0, 10) || hojeIso()
  );
  const [adotanteNome, setAdotanteNome] = useState(
    existenteHospital ? "" : (existente?.adotante_nome ?? "")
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
  const [termoUrl, setTermoUrl] = useState<string | null>(
    existente?.termo_url ?? null
  );

  // Leitura automática do Termo de Adoção por IA
  const [autoCadastrarAoLer, setAutoCadastrarAoLer] = useState(true);
  const [lendoTermo, setLendoTermo] = useState(false);
  const [statusLeitura, setStatusLeitura] = useState<{
    tipo: "sucesso" | "aviso";
    mensagem: string;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ocupado = saving || lendoTermo;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !ocupado) onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [ocupado, onClose]);

  async function salvarNoBanco(dados: {
    adocao_hospital?: boolean;
    data_adocao: string;
    adotante_nome: string;
    adotante_cpf: string;
    adotante_rg: string | null;
    adotante_telefone: string;
    adotante_email: string | null;
    adotante_endereco: string;
    adotante_bairro: string | null;
    adotante_cidade: string;
    local_adocao: string | null;
    observacoes: string | null;
    termo_url: string | null;
  }): Promise<Cao> {
    const response = await fetch("/api/admin/adocoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cao_id: cao.id,
        ...dados,
      }),
    });

    const data = (await response.json()) as { cao?: Cao; error?: string };
    if (!response.ok || !data.cao) {
      throw new Error(data.error || "Não foi possível registrar a adoção.");
    }
    return data.cao;
  }

  async function lerJsonSeguro<T>(response: Response): Promise<T> {
    const text = await response.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      if (response.status === 413 || text.includes("Request Entity Too Large")) {
        throw new Error(
          "O arquivo excedeu o limite de tamanho aceito pelo servidor. Tente reduzir o PDF/foto para menos de 10 MB."
        );
      }
      throw new Error(
        text.trim().slice(0, 180) ||
          `Resposta inesperada do servidor (HTTP ${response.status}).`
      );
    }
  }

  async function handleUploadTermo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError(null);
    setStatusLeitura(null);
    setLendoTermo(true);

    try {
      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");

      if (!isPdf && !file.type.startsWith("image/")) {
        throw new Error(
          "Envie o Termo de Adoção em PDF ou foto (JPG, PNG ou WebP)."
        );
      }

      if (file.size > 10 * 1024 * 1024) {
        throw new Error(
          "O arquivo do termo tem mais de 10 MB. Comprima ou tire uma foto mais leve (até 10 MB)."
        );
      }

      // Prepara arquivo (se for imagem > 1.5 MB, otimiza no navegador primeiro)
      let uploadBlob: Blob = file;
      let finalMime = isPdf ? "application/pdf" : file.type || "image/jpeg";
      const finalFileName = file.name || (isPdf ? "termo-adocao.pdf" : "termo-adocao.jpg");

      if (!isPdf && file.size > 1.5 * 1024 * 1024) {
        const prepared = await prepareImageForUpload(file);
        uploadBlob = base64ParaBlob(prepared.base64, prepared.mimeType);
        finalMime = prepared.mimeType;
      }

      // Arquivos <= 3,8 MB vão direto para leitura em memória (mais rápido e evita HTTP 401 de PDFs no Cloudinary);
      // arquivos maiores (3,8 MB a 10 MB) usam upload assinado direto no Cloudinary + download autenticado no servidor.
      let response: Response;
      if (uploadBlob.size <= 3.8 * 1024 * 1024) {
        const formData = new FormData();
        formData.append("file", uploadBlob, finalFileName);
        response = await fetch("/api/admin/adocoes/ler-termo", {
          method: "POST",
          body: formData,
        });
      } else {
        const signRes = await fetch("/api/admin/adocoes/assinar-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mimeType: finalMime }),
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
              "Arquivo acima de 3,8 MB requer Cloudinary configurado. Reduza o tamanho do arquivo e tente novamente."
          );
        }

        const cloudForm = new FormData();
        cloudForm.append("file", uploadBlob, finalFileName);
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
              `Erro ao enviar arquivo do termo para a nuvem (HTTP ${cloudRes.status}).`
          );
        }

        // Passo 2: envia apenas a URL + identificadores para a API baixar autenticado e ler com Gemini
        response = await fetch("/api/admin/adocoes/ler-termo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            termo_url: cloudJson.secure_url,
            publicId:
              cloudJson.public_id ||
              (signData.folder && signData.publicId
                ? `${signData.folder}/${signData.publicId}`
                : signData.publicId),
            resourceType: signData.resourceType,
            mimeType: finalMime,
          }),
        });
      }

      const payload = await lerJsonSeguro<{
        dados?: TermoAdocaoExtraido;
        termo_url?: string | null;
        aviso_upload?: string | null;
        error?: string;
      }>(response);

      if (!response.ok || !payload.dados) {
        throw new Error(
          payload.error || "Não foi possível ler os dados do Termo de Adoção."
        );
      }

      const d = payload.dados;
      const novoData = d.data_adocao || dataAdocao || hojeIso();
      const novoNome = d.adotante_nome || adotanteNome;
      const novoCpf = d.adotante_cpf
        ? formatarCpf(d.adotante_cpf)
        : adotanteCpf;
      const novoRg = d.adotante_rg ?? adotanteRg;
      const novoTelefone = d.adotante_telefone
        ? formatarTelefone(d.adotante_telefone)
        : adotanteTelefone;
      const novoEmail = d.adotante_email ?? adotanteEmail;
      const novoEndereco = d.adotante_endereco || adotanteEndereco;
      const novoBairro = d.adotante_bairro ?? adotanteBairro;
      const novoCidade = d.adotante_cidade || adotanteCidade || "Londrina - PR";
      const novoLocal = d.local_adocao || localAdocao || cao.localizacao || "";
      const novoObs = d.observacoes ?? observacoes;
      const novoTermoUrl = payload.termo_url || termoUrl;

      // Preenche todos os campos do formulário na tela
      setDataAdocao(novoData);
      setAdotanteNome(novoNome);
      setAdotanteCpf(novoCpf);
      setAdotanteRg(novoRg);
      setAdotanteTelefone(novoTelefone);
      setAdotanteEmail(novoEmail);
      setAdotanteEndereco(novoEndereco);
      setAdotanteBairro(novoBairro);
      setAdotanteCidade(novoCidade);
      setLocalAdocao(novoLocal);
      setObservacoes(novoObs);
      if (novoTermoUrl) setTermoUrl(novoTermoUrl);

      // Verifica se todos os campos obrigatórios vieram completos e válidos
      const pendencias: string[] = [];
      if (novoNome.trim().length < 3) pendencias.push("Nome completo");
      if (!validarCpf(novoCpf)) pendencias.push("CPF válido (11 dígitos)");
      if (somenteDigitos(novoTelefone).length < 10)
        pendencias.push("Telefone com DDD");
      if (novoEndereco.trim().length < 4) pendencias.push("Endereço");

      if (autoCadastrarAoLer && pendencias.length === 0) {
        setSaving(true);
        const caoSalvo = await salvarNoBanco({
          data_adocao: novoData,
          adotante_nome: novoNome.trim(),
          adotante_cpf: somenteDigitos(novoCpf),
          adotante_rg: novoRg.trim() || null,
          adotante_telefone: novoTelefone.trim(),
          adotante_email: novoEmail.trim() || null,
          adotante_endereco: novoEndereco.trim(),
          adotante_bairro: novoBairro.trim() || null,
          adotante_cidade: novoCidade.trim() || "Londrina - PR",
          local_adocao: novoLocal.trim() || null,
          observacoes: novoObs.trim() || null,
          termo_url: novoTermoUrl,
        });

        onSaved(
          caoSalvo,
          `Termo lido por IA e adoção cadastrada automaticamente para ${novoNome.trim()}!`
        );
        onClose();
        return;
      }

      if (pendencias.length > 0) {
        setStatusLeitura({
          tipo: "aviso",
          mensagem: `Termo lido! Os campos identificados já foram preenchidos abaixo. Confira/complete: ${pendencias.join(", ")} e clique em salvar.`,
        });
      } else {
        setStatusLeitura({
          tipo: "sucesso",
          mensagem:
            "Termo lido com sucesso! Todos os campos foram preenchidos automaticamente — confira e clique em salvar.",
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao processar o Termo de Adoção."
      );
    } finally {
      setLendoTermo(false);
      setSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!adocaoHospital) {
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
    }

    setSaving(true);
    try {
      const caoAtualizado = await salvarNoBanco({
        adocao_hospital: adocaoHospital,
        data_adocao: dataAdocao,
        adotante_nome: adocaoHospital
          ? ADOCAO_HOSPITAL_NOME
          : adotanteNome.trim(),
        adotante_cpf: adocaoHospital ? "" : somenteDigitos(adotanteCpf),
        adotante_rg: adocaoHospital ? null : adotanteRg.trim() || null,
        adotante_telefone: adocaoHospital ? "" : adotanteTelefone.trim(),
        adotante_email: adocaoHospital ? null : adotanteEmail.trim() || null,
        adotante_endereco: adocaoHospital ? "" : adotanteEndereco.trim(),
        adotante_bairro: adocaoHospital ? null : adotanteBairro.trim() || null,
        adotante_cidade: adotanteCidade.trim() || "Londrina - PR",
        local_adocao:
          localAdocao.trim() ||
          (adocaoHospital ? "Hospital Veterinário" : null),
        observacoes: observacoes.trim() || null,
        termo_url: termoUrl,
      });

      onSaved(
        caoAtualizado,
        adocaoHospital
          ? `${nomeAnimal} marcado como adotado (${ADOCAO_HOSPITAL_NOME}).`
          : undefined
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar dados da adoção."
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
        if (e.target === e.currentTarget && !ocupado) onClose();
      }}
    >
      <div className="modal-dialog" style={{ maxWidth: 700 }}>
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
            disabled={ocupado}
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
                marginBottom: 16,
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
                <strong
                  style={{ display: "block", fontSize: 15, color: "#1d1c3e" }}
                >
                  {nomeAnimal}
                </strong>
                <span style={{ fontSize: 13, color: "#4c5166" }}>
                  {especie} • {cao.sexo} • Porte {cao.porte} • {cao.idade} •{" "}
                  {cao.localizacao}
                </span>
              </div>
            </div>

            {/* Seletor de Tipo de Registro: Com dados do adotante vs Adoção pelo Hospital */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 10,
                marginBottom: 16,
              }}
            >
              <button
                type="button"
                disabled={ocupado}
                onClick={() => {
                  setAdocaoHospital(false);
                  setError(null);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "11px 14px",
                  borderRadius: 12,
                  border: !adocaoHospital
                    ? "2px solid #1b7a4e"
                    : "1px solid #cbd5e1",
                  background: !adocaoHospital ? "#ecfdf5" : "#ffffff",
                  color: !adocaoHospital ? "#065f46" : "#334155",
                  textAlign: "left",
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: 13,
                }}
              >
                <UserCheck size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
                <div>
                  <div>Com dados do adotante</div>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 500,
                      opacity: 0.85,
                      marginTop: 1,
                    }}
                  >
                    Preencher formulário ou importar Termo
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={ocupado}
                onClick={() => {
                  setAdocaoHospital(true);
                  setError(null);
                  setStatusLeitura(null);
                  if (!localAdocao.trim() || localAdocao.trim() === cao.localizacao) {
                    setLocalAdocao("Hospital Veterinário");
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "11px 14px",
                  borderRadius: 12,
                  border: adocaoHospital
                    ? "2px solid #2b5a9e"
                    : "1px solid #cbd5e1",
                  background: adocaoHospital ? "#eff6ff" : "#ffffff",
                  color: adocaoHospital ? "#1e3a8a" : "#334155",
                  textAlign: "left",
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: 13,
                }}
              >
                <Building2 size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
                <div>
                  <div>Adoção pelo Hospital</div>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 500,
                      opacity: 0.85,
                      marginTop: 1,
                    }}
                  >
                    Sem dados do adotante (registro rápido)
                  </div>
                </div>
              </button>
            </div>

            {adocaoHospital ? (
              <div
                style={{
                  padding: "13px 15px",
                  borderRadius: 12,
                  background: "#eff6ff",
                  border: "1px solid #bfdbfe",
                  color: "#1e3a8a",
                  fontSize: 13,
                  lineHeight: 1.45,
                  marginBottom: 16,
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                }}
              >
                <Building2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <div>
                  <strong>Adoção realizada pelo Hospital:</strong> o animal será
                  marcado como adotado sem exigir CPF, telefone ou endereço do
                  adotante. Se receber os dados depois, basta editar e mudar para{" "}
                  <em>Com dados do adotante</em>.
                </div>
              </div>
            ) : (
            <div
              style={{
                padding: "14px 16px",
                borderRadius: 12,
                background: "#eff6ff",
                border: "1px dashed #93c5fd",
                marginBottom: 18,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ flex: "1 1 260px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontWeight: 700,
                      fontSize: 13.5,
                      color: "#1e3a8a",
                    }}
                  >
                    <Sparkles size={15} aria-hidden="true" />
                    Importar Termo de Adoção Preenchido (Leitura Automática)
                  </div>
                  <p
                    style={{
                      fontSize: 12,
                      color: "#1e40af",
                      marginTop: 3,
                      lineHeight: 1.45,
                    }}
                  >
                    Envie o <strong>PDF</strong> ou <strong>foto</strong> do
                    termo assinado (impresso ou à mão). A IA lê os dados,
                    arquiva o documento e preenche/cadastra automaticamente.
                  </p>
                </div>

                <label
                  htmlFor="termo-adocao-upload"
                  className="btn btn-primary btn-sm"
                  style={{
                    cursor: ocupado ? "not-allowed" : "pointer",
                    opacity: ocupado ? 0.65 : 1,
                    flexShrink: 0,
                  }}
                >
                  {lendoTermo ? (
                    <>
                      <Loader2 size={15} className="spin" />
                      Lendo termo com IA...
                    </>
                  ) : (
                    <>
                      <FileUp size={15} />
                      Enviar Termo (PDF / Foto)
                    </>
                  )}
                </label>
                <input
                  id="termo-adocao-upload"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handleUploadTermo}
                  disabled={ocupado}
                  style={{ display: "none" }}
                />
              </div>

              <div
                style={{
                  marginTop: 10,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 7,
                    fontSize: 12,
                    fontWeight: 600,
                    color: "#1e3a8a",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={autoCadastrarAoLer}
                    onChange={(e) => setAutoCadastrarAoLer(e.target.checked)}
                    disabled={ocupado}
                  />
                  Cadastrar automaticamente ao finalizar a leitura (quando todos
                  os campos obrigatórios forem identificados)
                </label>

                {termoUrl && (
                  <a
                    href={`/api/admin/adocoes/termo?url=${encodeURIComponent(termoUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#14613d",
                      textDecoration: "underline",
                    }}
                  >
                    <ExternalLink size={13} />
                    Ver termo anexado
                  </a>
                )}
              </div>
            </div>
            )}

            {statusLeitura && (
              <div
                className={`alert ${
                  statusLeitura.tipo === "aviso"
                    ? "alert-warning"
                    : "alert-success"
                }`}
                role="status"
                style={{
                  marginBottom: 16,
                  background:
                    statusLeitura.tipo === "sucesso" ? "#e9f6ef" : undefined,
                  borderColor:
                    statusLeitura.tipo === "sucesso" ? "#a7f3d0" : undefined,
                  color:
                    statusLeitura.tipo === "sucesso" ? "#14613d" : undefined,
                }}
              >
                {statusLeitura.tipo === "sucesso" ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <AlertCircle size={18} />
                )}
                <span>{statusLeitura.mensagem}</span>
              </div>
            )}

            {error && (
              <div
                className="alert alert-error"
                role="alert"
                style={{ marginBottom: 16 }}
              >
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-grid">
              {!adocaoHospital && (
                <>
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
                </>
              )}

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
              disabled={ocupado}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-adopt"
              disabled={ocupado}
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
                  {adocaoHospital
                    ? existente
                      ? "Salvar como Adoção pelo Hospital"
                      : "Confirmar Adoção pelo Hospital"
                    : existente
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
