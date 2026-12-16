import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";
import { PinProvider } from "@/context/PinContext";
import { VaultProvider } from "@/context/VaultContext";
import { DocumentProvider } from "@/context/DocumentContext";
import { PwaRegister } from "@/components/PwaRegister";

export const metadata: Metadata = {
  title: "Keyora — Zero-Knowledge Password Manager",
  description:
    "End-to-end client-side encrypted password manager. Zero-knowledge architecture powered by AES-256-GCM and Firebase cloud storage.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/logo.png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Keyora",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon-32x32.png" sizes="32x32" type="image/png" />
        <link rel="icon" href="/favicon-16x16.png" sizes="16x16" type="image/png" />
        <link rel="icon" href="/logo.png" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body
        className="min-h-full flex flex-col font-sans antialiased"
      >
        <PwaRegister />
        <ThemeProvider>
          <AuthProvider>
            <PinProvider>
              <VaultProvider>
                <DocumentProvider>{children}</DocumentProvider>
              </VaultProvider>
            </PinProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
