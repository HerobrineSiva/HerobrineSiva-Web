import type { Metadata } from "next";
import { LandingPage } from "@/features/landing/components/landing-page";

export const metadata: Metadata = {
  title: "HerobrineSiva — THE LEGACY ARCHIVE",
  description:
    "A personal archive documenting the learning, work, and developer journey of HerobrineSiva.",
};

export default function Home() {
  return <LandingPage />;
}
