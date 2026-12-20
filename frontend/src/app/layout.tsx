import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/lib/auth-context";
import { themeInitScript } from "@/lib/theme";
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
  applicationName: "ANPDV",
  title: {
    default: "ANPDV — Gestão inteligente. Controle total.",
    template: "%s · ANPDV",
  },
  description:
    "ANPDV é o sistema de gestão comercial da ANovaStudio: PDV, estoque, caixa, financeiro, clientes e relatórios em um só lugar.",
  authors: [{ name: "ANovaStudio" }],
  creator: "ANovaStudio",
  publisher: "ANovaStudio",
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
  },
  robots: { index: false, follow: false },
  openGraph: {
    title: "ANPDV — Gestão inteligente. Controle total.",
    description:
      "ERP, PDV e gestão comercial para mercados, mercearias, depósitos, lojas e pequenos negócios.",
    siteName: "ANPDV",
    locale: "pt_BR",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#047857",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      data-theme="claro"
      suppressHydrationWarning
    >
      <body className="min-h-full">
        <Script
          id="anpdv-theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
        <ThemeProvider>
          <AuthProvider>
            {children}
            <Toaster
              position="top-right"
              richColors
              closeButton
              toastOptions={{ duration: 3500 }}
            />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
