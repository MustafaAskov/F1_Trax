"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";

import { createAirflow, ENDPLATE_PATH, WING_MAIN_PATH, WING_PATH, WING_PIVOT, type Airflow } from "@/components/title/airflow";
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

function Wheel({ cx, cy, spinRef }: { cx: number; cy: number; spinRef: (el: SVGGElement | null) => void }) {
  return (
    <g transform={`translate(${cx},${cy})`}>
      <g ref={spinRef}>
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
 * Titelbühne: der Vektorwagen in einer stilisierten Luftströmung. Ein Klick lässt ihn losfahren, die Stromlinien
 * fließen danach in ein rotes „F1“, dann geht es zum Ziel. Ohne JavaScript oder mit reduzierter Bewegung ist der
 * Wagen ein normaler Link.
 */
export function TitleCar({ href, label }: Props) {
  const router = useRouter();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const driveRef = useRef<SVGGElement>(null);
  const bodyRef = useRef<SVGGElement>(null);
  const wingRef = useRef<SVGGElement>(null);
  const spinRefs = useRef<(SVGGElement | null)[]>([]);
  const engine = useRef<Airflow | null>(null);
  const launched = useRef(false);
  const [isLaunched, setIsLaunched] = useState(false);

  useEffect(() => {
    const stage = stageRef.current, canvas = canvasRef.current, svg = svgRef.current;
    const drive = driveRef.current, body = bodyRef.current, wing = wingRef.current;
    if (!stage || !canvas || !svg || !drive || !body) return;
    let navigated = false;
    // next/font vergibt einen eigenen Familiennamen; der steht in der CSS-Variable
    const serif = getComputedStyle(document.documentElement).getPropertyValue("--font-source-serif").trim();
    const flow = createAirflow({
      stage, canvas, svg, drive, body,
      spins: spinRefs.current.filter((el): el is SVGGElement => el != null),
      wing,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      fontFamily: serif || "Georgia, serif",
      onDone: () => {
        if (navigated) return;
        navigated = true;
        router.push(href);
      },
    });
    engine.current = flow;
    return () => {
      flow.destroy();
      engine.current = null;
      // Next.js hält die Seite beim Weiternavigieren vor; beim Zurückkehren muss der Wagen wieder stehen
      launched.current = false;
      setIsLaunched(false);
      drive.removeAttribute("transform");
      body.removeAttribute("transform");
      wing?.removeAttribute("transform");
    };
  }, [href, router]);

  const onCarClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // Neuer Tab, Strg-Klick usw. bleiben normales Link-Verhalten
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !engine.current) return;
    e.preventDefault();
    e.stopPropagation(); // sonst würde der Klick auf der Bühne sofort überspringen
    if (launched.current) {
      engine.current.skip();
      return;
    }
    launched.current = true;
    setIsLaunched(true);
    engine.current.launch();
  };
  // Während Fahrt und Formation wechselt ein Klick irgendwo auf die Bühne sofort
  const onStageClick = () => {
    if (launched.current) engine.current?.skip();
  };

  const { width, height } = CAR_VIEWBOX;
  return (
    <div
      ref={stageRef}
      onClick={onStageClick}
      className={`relative flex min-h-svh flex-1 flex-col justify-end pb-[16vh] ${isLaunched ? "cursor-pointer" : ""}`}
    >
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 block h-full w-full" />
      <div className="relative mx-auto w-[92%] max-w-[960px] border-b border-rule sm:w-[80%]">
        <Link
          href={href}
          onClick={onCarClick}
          onPointerEnter={() => engine.current?.setHover(true)}
          onPointerLeave={() => engine.current?.setHover(false)}
          onFocus={() => engine.current?.setHover(true)}
          onBlur={() => engine.current?.setHover(false)}
          aria-label={label}
          className={`title-car block w-full focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-ink ${isLaunched ? "is-launched" : ""}`}
        >
            <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible" aria-hidden>
              <g ref={driveRef}>
                <defs>
                  {/* Endplatte nur als Umriss: Flächen dort ausblenden, die Luft strömt in der Rechnung hindurch */}
                  <mask id="title-endplate-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
                    <rect x={0} y={0} width={width} height={height} fill="#fff" />
                    <path d={ENDPLATE_PATH} fill="#000" />
                  </mask>
                  <clipPath id="title-endplate-clip">
                    <path d={ENDPLATE_PATH} />
                  </clipPath>
                </defs>
                <g className="title-shake">
                  <g ref={bodyRef}>
                    <g mask="url(#title-endplate-mask)">
                      <path d={CAR_PATHS.body} fill={CARBON} fillRule="evenodd" />
                      <path d={CAR_PATHS.titan} fill={TITAN} fillRule="evenodd" />
                      <path d={CAR_PATHS.titanLight} fill={TITAN_LIGHT} fillRule="evenodd" />
                      <path d={CAR_PATHS.red} fill={RED} fillRule="evenodd" />
                    </g>
                    {/* Hauch von Carbon, damit die Endplatte als durchsichtige Fläche lesbar bleibt */}
                    <path d={CAR_PATHS.body} fill={CARBON} fillOpacity={0.12} fillRule="evenodd" clipPath="url(#title-endplate-clip)" />
                    <path d={WING_MAIN_PATH} fill={CARBON} stroke="#6a6963" strokeWidth={1} strokeLinejoin="round" />
                    {/* Feine helle Kontur, damit Carbon auf dem dunklen Grund nicht verschwindet */}
                    <path d={CAR_PATHS.body} fill="none" stroke="#5a5954" strokeWidth={1} strokeLinejoin="round" fillRule="evenodd" />
                    {/* Drehbares Flügelblatt an der Oberkante der Endplatte (Prinzip „Macarena“-Flügel) */}
                    <g ref={wingRef}>
                      <path
                        d={WING_PATH}
                        fill={CARBON}
                        stroke="#6a6963"
                        strokeWidth={1}
                        strokeLinejoin="round"
                      />
                      <circle cx={WING_PIVOT.x} cy={WING_PIVOT.y} r={2.6} fill={TITAN} />
                    </g>
                    {WHEELS.map(([x, y], i) => (
                      <Wheel key={x} cx={x} cy={y} spinRef={(el) => { spinRefs.current[i] = el; }} />
                    ))}
                  </g>
                </g>
              </g>
            </svg>
          </Link>
      </div>
    </div>
  );
}
