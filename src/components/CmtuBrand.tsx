import Link from "next/link";

interface CmtuBrandProps {
  subtitle: string;
  title?: string;
  href?: string;
  compact?: boolean;
}

export function CmtuBrand({
  subtitle,
  title = "Vitrine de Adoção de Cães e Gatos",
  href = "/",
  compact = false,
}: CmtuBrandProps) {
  const content = (
    <div className={`cmtu-brand ${compact ? "is-compact" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/logo-cmtu.png"
        alt="CMTU Londrina — Companhia Municipal de Trânsito e Urbanização"
        className="cmtu-logo-img"
      />
      <span className="cmtu-brand-divider" aria-hidden="true" />
      <div className="cmtu-brand-text">
        <span className="cmtu-brand-kicker">{subtitle}</span>
        {compact ? (
          <strong className="cmtu-brand-title">{title}</strong>
        ) : (
          <h1 className="cmtu-brand-title">{title}</h1>
        )}
      </div>
    </div>
  );

  if (!href) return content;

  return (
    <Link href={href} className="cmtu-brand-link" aria-label={`CMTU Londrina — ${title}`}>
      {content}
    </Link>
  );
}
