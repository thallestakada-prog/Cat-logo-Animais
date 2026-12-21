import { Cat, Dog } from "lucide-react";
import type { EspecieAnimal } from "@/types/cao";

interface EspecieIconProps {
  especie: EspecieAnimal;
  size?: number;
}

/**
 * Ícone consistente para cada espécie (Cachorro, Gato ou Equino) no traço Lucide.
 */
export function EspecieIcon({ especie, size = 14 }: EspecieIconProps) {
  if (especie === "Gato") {
    return <Cat size={size} aria-hidden="true" />;
  }
  if (especie === "Equino") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 20v-7.5c0-2.5 1.5-4.5 4-5.5l2-3.5 2 1.5 1.5-1.5 1 2.5 3.5 2.5c.8.6 1 1.7.5 2.5l-.8 1.3c-.5.8-1.5 1.2-2.4.9l-2.3-.7V20" />
        <path d="M14 14.5c-1.5 1-3.5 1-5 .5" />
        <circle cx="14.5" cy="8.5" r="0.6" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return <Dog size={size} aria-hidden="true" />;
}
