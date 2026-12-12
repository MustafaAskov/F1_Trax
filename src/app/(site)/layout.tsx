// Rahmen und Fußzeile für alle Seiten außer der Startseite (die ist ein Vollbild).
import type { ReactNode } from "react";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1360px] px-4 pt-6 pb-8 sm:px-10">
      {children}
      <footer className="mt-8 border-t border-ink pt-3 text-[12px] text-muted">
        F1_Trax ist ein inoffizielles Hobbyprojekt und steht in keiner Verbindung zur Formel 1, zur FIA oder zu
        einem Team. Daten: OpenF1 (openf1.org). Bremspunkte und Beschleunigung sind aus rund 3,7 Messungen pro
        Sekunde berechnet.
      </footer>
    </div>
  );
}
