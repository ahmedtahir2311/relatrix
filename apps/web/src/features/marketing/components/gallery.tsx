import type { CSSProperties } from "react";
import Image from "next/image";
import { Reveal } from "./reveal";

const SHOTS = [
  { src: "generate", width: 878, height: 1044, show: "w-[min(74vw,380px)]", tilt: -1.5, title: "Rows, table by table", text: "Set a count for each table and choose where the data goes." },
  { src: "sql-drawer", width: 1484, height: 572, show: "w-[min(86vw,720px)]", tilt: 1.2, title: "SQL is a way to draw, too", text: "Type a CREATE TABLE and it appears on the canvas." },
  { src: "insert-order", width: 1036, height: 742, show: "w-[min(82vw,480px)]", tilt: -1, title: "A look before it starts", text: "How many rows, how large, and in which order." },
  { src: "migrate", width: 1436, height: 1372, show: "w-[min(80vw,480px)]", tilt: 1.5, title: "Read the migration first", text: "Every statement is shown. Nothing has run yet." },
  { src: "connection", width: 1116, height: 1178, show: "w-[min(76vw,430px)]", tilt: -1.3, title: "Your own databases", text: "Test a connection before you save it." },
];

export function Gallery(): React.ReactElement {
  return (
    <section className="py-(--section)">
      <Reveal className="mx-auto max-w-[1440px] px-(--gutter)">
        <h2 id="gallery-title" className="mk-display max-w-[14ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">
          What it looks like <em>when you’re in it</em>
        </h2>
      </Reveal>
      {/* Focusable, so the arrow keys scroll it */}
      <div role="region" aria-labelledby="gallery-title" tabIndex={0} className="mk-rail mt-8 -outline-offset-4!">
        {SHOTS.map((s) => (
          <figure key={s.src} className={s.show}>
            <div className="mk-print" style={{ "--tilt": `${s.tilt}deg` } as CSSProperties}>
              <div>
                <Image
                  src={`/marketing/${s.src}.webp`}
                  alt={`Relatrix: ${s.title.toLowerCase()}`}
                  width={s.width}
                  height={s.height}
                  sizes="(max-width: 640px) 86vw, 720px"
                  className="block h-auto w-full"
                />
              </div>
            </div>
            <figcaption className="mt-7 max-w-[36ch] text-muted-foreground">
              <span className="block font-serif text-[1.45rem] leading-tight text-foreground">{s.title}</span>
              <span className="mt-1 block">{s.text}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
