"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";

type Props = { href: string; src: string; width: number; height: number; alt: string };

/**
 * Der Wagen steht still und schaut nach links. Ein Klick lässt ihn links aus dem Bild fahren,
 * danach geht es zum Ziel. Ohne JavaScript oder mit reduzierter Bewegung ist es ein normaler Link.
 */
export function TitleCar({ href, src, width, height, alt }: Props) {
  const router = useRouter();
  const [launched, setLaunched] = useState(false);

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // Neuer Tab, Strg-Klick usw. bleiben normales Link-Verhalten
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    if (!launched) setLaunched(true);
  };

  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label={`${alt}. Anklicken, um zum Rennverzeichnis zu fahren.`}
      className="group relative block w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-ink"
    >
      {/* Fahrtwind: Linien hinter dem Wagen, nur beim Losfahren sichtbar */}
      <span aria-hidden className={`title-streaks ${launched ? "is-on" : ""}`}>
        {[18, 34, 52, 66, 80].map((top, i) => (
          <span key={top} style={{ top: `${top}%`, animationDelay: `${i * 40}ms` }} />
        ))}
      </span>
      <span
        className={`title-car block ${launched ? "is-launched" : ""}`}
        onAnimationEnd={(e) => {
          if (e.animationName === "title-car-launch") router.push(href);
        }}
      >
        <Image src={src} alt="" width={width} height={height} preload sizes="(min-width: 1060px) 960px, 92vw" className="block h-auto w-full" />
      </span>
    </Link>
  );
}
