"use client";

import {
  BookOpen,
  Cat,
  CheckCircle2,
  Clock,
  Dog,
  MapPin,
  MessageCircle,
  Scale,
  UserRound,
} from "lucide-react";
import {
  construirLinkWhatsApp,
  formatarPeso,
  obterEspecie,
  obterNomeExibicao,
  type Cao,
} from "@/types/cao";

interface DogCardProps {
  cao: Cao;
  whatsappNumber?: string;
  onReadStory: (cao: Cao) => void;
}

export function DogCard({ cao, whatsappNumber, onReadStory }: DogCardProps) {
  const { texto: nomeExibicao, semNome } = obterNomeExibicao(cao.nome);
  const especie = obterEspecie(cao.especie);
  const isGato = especie === "Gato";
  const adotado = cao.status === "adotado";
  const whatsappUrl = construirLinkWhatsApp(cao, whatsappNumber);

  return (
    <article
      className={`dog-card ${adotado ? "is-adopted" : ""}`}
      aria-label={`Ficha de ${nomeExibicao} (${especie})`}
    >
      <div className="dog-photo-wrap">
        <img
          src={cao.foto_url}
          alt={
            semNome
              ? `Fotografia de ${isGato ? "gato" : "cão"} aguardando um nome em ${cao.localizacao}`
              : `Fotografia de ${nomeExibicao} (${especie})`
          }
          className="dog-photo"
          loading="lazy"
        />

        {adotado && (
          <span className="status-badge adotado">
            <CheckCircle2 size={13} aria-hidden="true" />
            Adotado
          </span>
        )}

        <span
          className="porte-tag"
          style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
        >
          {isGato ? (
            <Cat size={13} aria-hidden="true" />
          ) : (
            <Dog size={13} aria-hidden="true" />
          )}
          {especie} • {cao.porte}
        </span>
      </div>

      <div className="dog-card-body">
        <h2 className={`dog-name ${semNome ? "is-unnamed" : ""}`}>
          {nomeExibicao}
        </h2>

        <div className="dog-meta-grid">
          <div className="dog-meta-item" title={`Espécie: ${especie}`}>
            {isGato ? (
              <Cat size={15} aria-hidden="true" />
            ) : (
              <Dog size={15} aria-hidden="true" />
            )}
            <span>{especie}</span>
          </div>

          <div className="dog-meta-item" title={`Sexo: ${cao.sexo}`}>
            <UserRound size={15} aria-hidden="true" />
            <span>{cao.sexo}</span>
          </div>

          <div className="dog-meta-item" title={`Idade: ${cao.idade}`}>
            <Clock size={15} aria-hidden="true" />
            <span>{cao.idade}</span>
          </div>

          <div
            className="dog-meta-item"
            title={`Peso aproximado: ${formatarPeso(cao.peso_aproximado)}`}
          >
            <Scale size={15} aria-hidden="true" />
            <span>Peso aprox. {formatarPeso(cao.peso_aproximado)}</span>
          </div>

          <div
            className="dog-meta-item dog-meta-location"
            title={`Local onde está: ${cao.localizacao}`}
          >
            <MapPin size={15} aria-hidden="true" />
            <span>{cao.localizacao}</span>
          </div>
        </div>

        <div className="dog-story-block">
          <p className="dog-story-excerpt">{cao.historia}</p>
          <button
            type="button"
            className="read-story-btn"
            onClick={() => onReadStory(cao)}
            id={`read-story-${cao.id}`}
          >
            <BookOpen size={14} aria-hidden="true" />
            Ler história completa
          </button>
        </div>

        {adotado ? (
          <span className="adopt-btn is-adopted-state" aria-disabled="true">
            <CheckCircle2 size={17} aria-hidden="true" />
            Já encontrou um lar
          </span>
        ) : (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="adopt-btn"
            id={`adopt-btn-${cao.id}`}
          >
            <MessageCircle size={17} aria-hidden="true" />
            Quero Adotar
          </a>
        )}
      </div>
    </article>
  );
}
