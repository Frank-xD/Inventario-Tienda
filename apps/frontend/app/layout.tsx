import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { PuertaAcceso } from "@/components/auth/puerta-acceso";
import { Toaster } from "@/components/ui/toast";
import { MODO_LOCAL } from "@/lib/local";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Mi Tiendita",
  description: "Inventario, ventas y caja de la tienda",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Aplica el modo oscuro guardado (lib/tema.ts) antes de pintar, sin parpadeo. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem("tema")==="oscuro")document.documentElement.classList.add("dark")}catch(e){}})()`,
          }}
        />
        {/* App de celular: la API y la base de datos corren dentro de la app. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- type="module" ya es diferido */}
        {MODO_LOCAL && <script type="module" src="/local/api.js" />}
      </head>
      <body className="min-h-full flex flex-col">
        <PuertaAcceso>{children}</PuertaAcceso>
        <Toaster />
      </body>
    </html>
  );
}
