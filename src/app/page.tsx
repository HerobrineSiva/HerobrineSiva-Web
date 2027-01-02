import type { Metadata } from "next";
import { LandingPage } from "@/features/landing/components/landing-page";

export const metadata: Metadata = {
  title: "HerobrineSiva — THE LEGACY ARCHIVE",
  alternates: { canonical: "/" },
  description:
    "The official personal archive of Sivasakthi Rajan S, who owns and operates the online identity HerobrineSiva. Explore his learning, work, and developer journey.",
};

export default function Home() {
  return <LandingPage />;
}
