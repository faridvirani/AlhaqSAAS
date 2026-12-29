"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebase";
import { subscribeCurrentPerson } from "@/lib/realtime-data";
import { Sidebar } from "@/components/sidebar";

export function AccountShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    if (!auth) {
      setChecking(false);
      router.replace("/login");
      return;
    }

    let stopPerson = () => {};
    const stopAuth = onAuthStateChanged(auth, (current) => {
      stopPerson();
      setUser(null);
      if (!current) {
        setChecking(false);
        router.replace("/login");
        return;
      }

      setChecking(true);
      stopPerson = subscribeCurrentPerson(
        current.uid,
        (person) => {
          if (!person) {
            setChecking(false);
            router.replace("/login");
            return;
          }
          setUser(current);
          setChecking(false);
        },
        () => {
          setChecking(false);
          router.replace("/login");
        },
      );
    });

    return () => {
      stopAuth();
      stopPerson();
    };
  }, [router]);

  if (checking || !user) {
    return (
      <main className="grid min-h-screen place-items-center bg-surface">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-200 border-t-primary" />
          <p className="mt-3 text-sm text-slate-500">Checking your account...</p>
        </div>
      </main>
    );
  }

  return (
    <>
      <Sidebar user={user} onCollapsedChange={setSidebarCollapsed} />
      <main className={`min-h-screen px-4 pb-24 pt-20 transition-[margin] duration-300 sm:px-6 lg:px-8 lg:pt-8 ${sidebarCollapsed ? "lg:ml-[5.5rem]" : "lg:ml-64"}`}>
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </>
  );
}
