import type { Metadata } from "next";
import "./globals.css";
import { AppToaster } from "@/components/app-toaster";

export const metadata: Metadata = {
  title: "Affiliate Pro",
  description: "Tableau de bord de la plateforme d'affiliation",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
