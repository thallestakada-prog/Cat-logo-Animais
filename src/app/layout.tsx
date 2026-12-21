import type { Metadata } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  axes: ["opsz"],
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CMTU Londrina — Vitrine de Adoção de Cães, Gatos e Equinos",
  description:
    "Programa de Adoção Responsável da CMTU Londrina (Companhia Municipal de Trânsito e Urbanização). Conheça cães e gatos disponíveis, filtre por espécie, sexo, porte e local e entre em contato para adotar.",
  icons: {
    icon: "/images/logo-cmtu.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${fraunces.variable} ${plusJakartaSans.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
