import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";
import ClientLayout from "@/components/layout/ClientLayout";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "Cacho's Tools — Suite do Professor",
  description: "Suite de ferramentas para professores de desenvolvimento mobile. Avalie atividades, colete notas do Moodle e crie aulas rapidamente.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="pt-BR"
      data-theme="dark"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}
