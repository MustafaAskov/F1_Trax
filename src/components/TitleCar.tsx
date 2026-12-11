"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type AnimationEvent, type MouseEvent } from "react";

import { CAR_PATHS, CAR_VIEWBOX, WHEEL_RADIUS, WHEELS } from "@/components/title/carPaths";

type Props = { href: string; label: string };

// Lackierung (Vorlage B): Carbon, Titan, helles Titan, Rot
const CARBON = "#1d1d1f";
const TITAN = "#a8a7a2";
const TITAN_LIGHT = "#d3d2cc";
const RED = "#e0261f";

const SPOKES = Array.from({ length: 10 }, (_, i) => (i / 10) * 2 * Math.PI);

/** Bogen auf dem Reifen, Winkel in Grad (0 = rechts, im Uhrzeigersinn). */
function arc(a0: number, a1: number, r = 46): string {
  const p = (a: number) => [r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180)].map((v) => v.toFixed(1));
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`;
}
const STRIPES = `${arc(125, 235)} ${arc(-55, 55)}`;

function Wheel({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g transform={`translate(${cx},${cy})`}>
      <g className="title-spin">
        <circle r={WHEEL_RADIUS} fill="#151517" />
        <circle r={WHEEL_RADIUS - 1} fill="none" stroke="#2a2a2d" strokeWidth={2} />
        {/* Rote Flankenstreifen wie bei weichen Reifen, ohne Schrift */}
        <path d={STRIPES} fill="none" stroke={RED} strokeWidth={4.5} strokeLinecap="round" />
        <circle r={35} fill="#0b0b0c" stroke="#2c2c30" strokeWidth={2} />
        <g stroke="#3a3a3f" strokeWidth={2.2}>
          {SPOKES.map((a) => (
            <line key={a} x1={0} y1={0} x2={(30 * Math.cos(a)).toFixed(1)} y2={(30 * Math.sin(a)).toFixed(1)} />
          ))}
        </g>
        <circle r={7} fill={RED} />
      </g>
    </g>
  );
}

/**
 * Der Titelwagen als Vektorgrafik. Er steht still und schaut nach links; ein Klick lässt die Räder
 * hochdrehen und den Wagen links aus dem Bild fahren, danach geht es zum Ziel.
 * Ohne JavaScript oder mit reduzierter Bewegung ist es ein normaler Link.
 */
export function TitleCar({ href, label }: Props) {
  const router = useRouter();
  const [launched, setLaunched] = useState(false);

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // Neuer Tab, Strg-Klick usw. bleiben normales Link-Verhalten
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    setLaunched(true);
  };
  const onDriveEnd = (e: AnimationEvent<SVGGElement>) => {
    if (e.animationName === "title-drive") router.push(href);
  };

  const { width, height } = CAR_VIEWBOX;
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label={label}
      className={`title-car block w-full focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-ink ${launched ? "is-launched" : ""}`}
    >
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible" aria-hidden>
        {/* Fahrtwind hinter dem Wagen, nur beim Losfahren sichtbar */}
        <g className="title-streaks">
          {[40, 70, 100, 130, 160].map((y, i) => (
            <line key={y} x1={560 + i * 20} y1={y} x2={860 + i * 20} y2={y} style={{ animationDelay: `${i * 40 + 200}ms` }} />
          ))}
        </g>
        <g className="title-drive" onAnimationEnd={onDriveEnd}>
          <g className="title-body">
            <path d={CAR_PATHS.body} fill={CARBON} fillRule="evenodd" />
            <path d={CAR_PATHS.titan} fill={TITAN} fillRule="evenodd" />
            <path d={CAR_PATHS.titanLight} fill={TITAN_LIGHT} fillRule="evenodd" />
            <path d={CAR_PATHS.red} fill={RED} fillRule="evenodd" />
            {/* Feine helle Kontur, damit Carbon auf dem dunklen Grund nicht verschwindet */}
            <path d={CAR_PATHS.body} fill="none" stroke="#5a5954" strokeWidth={1} strokeLinejoin="round" fillRule="evenodd" />
            {WHEELS.map(([x, y]) => (
              <Wheel key={x} cx={x} cy={y} />
            ))}
          </g>
        </g>
      </svg>
    </Link>
  );
}
