import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import BottomNav from "@/components/BottomNav";
import { AthleteProvider } from "@/contexts/AthleteContext";

const geist = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TriTrack",
  description: "Planificador de entrenamientos de triatlón con IA",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body className={`${geist.variable} antialiased`}>
        <AthleteProvider>
          {children}
          <BottomNav />
        </AthleteProvider>
      </body>
    </html>
  );
}
