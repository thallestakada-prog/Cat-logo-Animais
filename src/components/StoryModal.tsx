"use client";

import { useEffect } from "react";
import {
  Cat,
  CheckCircle2,
  Clock,
  Dog,
  MapPin,
  MessageCircle,
  Scale,
  UserRound,
  X,
} from "lucide-react";
import {
  construirLinkWhatsApp,
  formatarPeso,
  obterEspecie,
  obterNomeExibicao,
  type Cao,
} from "@/types/cao";

interface StoryModalProps {
  cao: Cao | null;
  whatsappNumber?: string;
  onClose: () => void;
}

export function StoryModal({ cao, whatsappNumber, onClose }: StoryModalProps) {
  useEffect(() => {
    if (!cao) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [cao, onClose]);

  if (!cao) return null;

  const { texto: nomeExibicao, semNome } = obterNomeExibicao(cao.nome);
  const especie = obterEspecie(cao.especie);
  const isGato = especie === "Gato";
  const adotado = cao.status === "adotado";
  const whatsappUrl = construirLinkWhatsApp(cao, whatsappNumber);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog">
        <div className="modal-header">
          <h2
            id="story-modal-heading"
            className={`modal-title ${semNome ? "dog-name is-unnamed" : ""}`}
          >
            {nomeExibicao}
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Fechar história"
            id="close-story-modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="story-modal-body">
          <div className="story-modal-top">
            <img
              src={cao.foto_url}
              alt={`Foto de ${nomeExibicao} (${especie})`}
              className="story-modal-photo"
            />

            <div className="story-modal-meta">
              <div>
                <span className={`inline-badge ${cao.status}`}>
                  {adotado ? "Adotado" : "Disponível para adoção"}
                </span>
              </div>

              <div className="dog-meta-item">
                {isGato ? (
                  <Cat size={16} aria-hidden="true" />
                ) : (
                  <Dog size={16} aria-hidden="true" />
                )}
                <span>{especie}</span>
              </div>

              <div className="dog-meta-item">
                <UserRound size={16} aria-hidden="true" />
                <span>
                  {cao.sexo} • Porte {cao.porte}
                </span>
              </div>

              <div className="dog-meta-item">
                <Clock size={16} aria-hidden="true" />
                <span>Idade: {cao.idade}</span>
              </div>

              <div className="dog-meta-item">
                <Scale size={16} aria-hidden="true" />
                <span>Peso aprox.: {formatarPeso(cao.peso_aproximado)}</span>
              </div>

              <div className="dog-meta-item dog-meta-location">
                <MapPin size={16} aria-hidden="true" />
                <span>{cao.localizacao}</span>
              </div>
            </div>
          </div>

          <div className="story-modal-text">{cao.historia}</div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
          >
            Fechar
          </button>

          {adotado ? (
            <span className="btn btn-secondary" aria-disabled="true">
              <CheckCircle2 size={16} aria-hidden="true" />
              Já encontrou um lar
            </span>
          ) : (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-adopt"
              id="modal-adopt-btn"
            >
              <MessageCircle size={16} aria-hidden="true" />
              Quero Adotar
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
