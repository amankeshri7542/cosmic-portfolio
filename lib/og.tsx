import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const ogSize = { width: 1200, height: 630 };

const LAYERS = ["Interface", "API", "Data", "Cloud", "AI"];

async function portraitDataUri() {
  const sharp = (await import("sharp")).default;
  const png = await sharp(path.join(process.cwd(), "public/about/aman-sm.webp")).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

export async function ogImage({ eyebrow, title, footer, photo = false }: { eyebrow: string; title: string; footer: string; photo?: boolean }) {
  const font = await readFile(path.join(process.cwd(), "node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff"));
  const portrait = photo ? await portraitDataUri() : null;
  const size = title.length > 70 ? 56 : title.length > 40 ? 68 : photo ? 76 : 84;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          color: "#f7f5f8",
          fontFamily: "Bricolage",
          // the marbled field, still: pink, periwinkle, orange and lime pools on aubergine
          background:
            "radial-gradient(circle at 10% 12%, rgba(234,63,197,0.55), rgba(20,10,24,0) 46%), radial-gradient(circle at 92% 22%, rgba(114,164,248,0.5), rgba(20,10,24,0) 48%), radial-gradient(circle at 58% -6%, rgba(255,108,36,0.45), rgba(20,10,24,0) 40%), radial-gradient(circle at 30% 108%, rgba(231,255,102,0.3), rgba(20,10,24,0) 44%), #140a18",
          position: "relative",
        }}
      >
        {portrait && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={portrait} width={360} height={540} alt="" style={{ position: "absolute", right: 40, bottom: -40 }} />
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 24, color: "#e7ff66" }}>
          <div style={{ width: 14, height: 14, borderRadius: 7, background: "#ea3fc5" }} />
          {eyebrow}
        </div>
        <div style={{ display: "flex", fontSize: size, lineHeight: 1.02, letterSpacing: -2, maxWidth: portrait ? 700 : 1000 }}>{title}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 22, color: "#d0ccd8" }}>
          <div style={{ display: "flex", gap: 10 }}>
            {LAYERS.map((l, i) => (
              <div key={l} style={{ display: "flex", padding: "8px 16px", borderRadius: 999, border: `2px solid ${["#e7ff66", "#ea3fc5", "#72a4f8", "#ff6c24", "#3fd0c4"][i]}`, background: "rgba(8,7,9,0.72)", color: "#f7f5f8" }}>
                {l}
              </div>
            ))}
          </div>
          {!portrait && <div style={{ display: "flex" }}>{footer}</div>}
        </div>
      </div>
    ),
    { ...ogSize, fonts: [{ name: "Bricolage", data: font, style: "normal", weight: 700 }] },
  );
}

/** Render once and reuse: the image bytes are cached, so query-string variations can't force re-rendering. */
export async function cachedOgPng(args: { eyebrow: string; title: string; footer: string; photo?: boolean }) {
  "use cache";
  const res = await ogImage(args);
  return new Uint8Array(await res.arrayBuffer());
}

export function pngResponse(bytes: Uint8Array) {
  return new Response(bytes as unknown as BodyInit, {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" },
  });
}
