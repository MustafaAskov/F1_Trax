import type { Metadata } from "next";
import { IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const serif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const sans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

export const metadata: Metadata = {
  title: { default: "F1_Trax", template: "%s · F1_Trax" },
  description: "Rennanalysen aus offenen Telemetriedaten: Positionsverlauf, Reifenstrategie und Bremsvergleich.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className={`${serif.variable} ${sans.variable} antialiased`}>
      <body className="min-h-screen">
        <div className="mx-auto max-w-[1360px] px-10 pt-6 pb-8">
          {children}
          <footer className="mt-8 border-t border-ink pt-3 text-[12px] text-muted">
            F1_Trax ist ein inoffizielles Hobbyprojekt und steht in keiner Verbindung zur Formel 1, zur FIA oder zu
            einem Team. Daten: OpenF1 (openf1.org). Bremspunkte und Beschleunigung sind aus rund 3,7 Messungen pro
            Sekunde berechnet.
          </footer>
        </div>
      </body>
    </html>
  );
}
