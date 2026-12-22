import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TeachyPeasy",
  description: "Recursos educativos digitales para docentes",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}
