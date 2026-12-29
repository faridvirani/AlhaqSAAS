"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { Brand } from "@/components/brand";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
export default function Login() {
  const r = useRouter(),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [showPassword, setShowPassword] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!auth) {
      setError("Firebase is not configured.");
      return;
    }
    try {
      setBusy(true);
      if (auth.currentUser) await signOut(auth);
      await signInWithEmailAndPassword(auth, email, password);
      r.replace("/dashboard");
    } catch {
      setError("Invalid email or password.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="grid min-h-screen place-items-center bg-[#f6f8fc] p-4">
      <form onSubmit={submit} className="card w-full max-w-md p-7 sm:p-9">
        <div className="mb-8 flex justify-center">
          <Brand center />
        </div>
        <label className="label">Email </label>
        <div className="relative mb-4">
          <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
          <input
            type="email"
            className="input !pl-10"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <label className="label">Password</label>
        <div className="relative">
          <LockKeyhole
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            size={17}
          />
          <input
            type={showPassword ? "text" : "password"}
            className="input !pl-10 !pr-11"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
        {error && (
          <p className="mt-4 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </p>
        )}
        <button disabled={busy} className="btn-primary mt-5 w-full">
          {busy ? "Signing in..." : "Login"}
        </button>
        <p className="mt-5 text-center text-[11px] text-slate-400">
          {isFirebaseConfigured
            ? "Firebase authentication enabled"
            : "Firebase configuration required"}
        </p>
      </form>
    </main>
  );
}
