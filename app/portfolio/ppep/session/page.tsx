import { Suspense } from "react";
import { PpepSessionAttendance } from "@/components/ppep-session-attendance";

export default function PpepSessionPage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center">Loading session...</main>}><PpepSessionAttendance /></Suspense>;
}
