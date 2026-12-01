import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
// BUG CORREGIDO (v31): TODA la aplicación muestra sus avisos con `toast` de
// "sonner" (errores de acceso, confirmaciones de guardado, validaciones de
// formularios), pero aquí solo se montaba el Toaster de shadcn/radix, que
// es otro sistema distinto. Sin montar el de sonner, ningún aviso se veía:
// un código de acceso rechazado no mostraba absolutamente nada.
import { Toaster as SonnerToaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Stroop Eye-Tracking — Evaluación Neuropsicológica",
  description: "Sistema computarizado de evaluación neuropsicológica basado en el paradigma Stroop con registro de eye tracking y NASA-TLX.",
  keywords: ["Stroop", "eye tracking", "neuropsicología", "carga cognitiva", "NASA-TLX"],
  // El ícono de la pestaña (v38) se toma de src/app/icon.svg, favicon.ico y
  // apple-icon.png (convención de Next.js); no se carga nada de sitios externos.
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
        <SonnerToaster richColors position="top-center" />
      </body>
    </html>
  );
}
