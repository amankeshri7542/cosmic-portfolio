import { cachedOgPng, ogSize, pngResponse } from "@/lib/og";

export const alt = "Aman Keshri, software engineer at CodeApto. Colourful on the outside, boringly reliable on the inside.";
export const size = ogSize;
export const contentType = "image/png";

export default async function Image() {
  return pngResponse(await cachedOgPng({ eyebrow: "Aman Keshri · Software Engineer at CodeApto · Bengaluru", title: "Colourful on the outside, boringly reliable on the inside.", footer: "amankeshri.com", photo: true }));
}
