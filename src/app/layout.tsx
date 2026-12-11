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
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
