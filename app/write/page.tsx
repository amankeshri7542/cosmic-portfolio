import type { Metadata } from "next";
import { Studio } from "@/components/write/Studio";

export const metadata: Metadata = {
  title: "Studio",
  robots: { index: false, follow: false, nocache: true },
};

/** The private studio: overview, the publishing desk, messages and site settings. A client app; every action goes through authenticated APIs. */
export default function WritePage() {
  return <Studio />;
}
