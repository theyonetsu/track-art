"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Logo from "../../components/Logo";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [step, setStep] = useState<"login" | "totp">("login");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const res = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Identifiants invalides");
      // En 2FA, le serveur ne délivre plus de session tant que le code n'est pas
      // fourni : il rend un jeton intermédiaire valable 5 minutes.
      if (data.totpEnabled) { setToken(data.totp_token); setStep("totp"); }
      else { localStorage.setItem("token", data.access_token); router.push("/admin/dashboard"); }
    } catch (err) { setError(err instanceof Error ? err.message : "Erreur"); } finally { setLoading(false); }
  }

  async function handleTotp(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const res = await fetch(`${API}/auth/login-2fa`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ totp_token: token, code: totp }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Code invalide");
      localStorage.setItem("token", data.access_token); router.push("/admin/dashboard");
    } catch (err) { setError(err instanceof Error ? err.message : "Erreur"); } finally { setLoading(false); }
  }

  return (
    <main id="contenu" className="min-h-screen bg-sand text-ink grid grid-cols-1 lg:grid-cols-2 relative">
      <Link href="/" className="absolute top-6 left-6 z-10 label text-ink-soft hover:text-terracotta transition-colors flex items-center gap-2 lg:text-sand lg:hover:text-sand">
        <span aria-hidden="true">←</span> Accueil
      </Link>
      <div aria-hidden="true" className="hidden lg:block relative" style={{ backgroundImage: "url(/showcase/reception-bokeh.webp)", backgroundSize: "cover", backgroundPosition: "center" }}><div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(34,27,24,0) 40%, rgba(34,27,24,0.55) 100%)" }} /><p className="absolute bottom-12 left-12 right-12 font-serif italic text-3xl text-sand leading-snug">« La galerie qui donne envie d’acheter. »</p></div>
      <div className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm card p-10 flex flex-col gap-10 fade-up">
          <div className="flex flex-col gap-3 items-center text-center">
            <Logo size="lg" />
            <p className="label text-muted">{step === "login" ? "Espace photographe" : "Vérification en deux étapes"}</p>
          </div>
          {step === "login" ? (
            <form onSubmit={handleLogin} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5"><span className="field-label">Email</span>
                <input type="email" autoComplete="email" placeholder="vous@studio.fr" value={email} onChange={(e) => setEmail(e.target.value)} className="input" required />
              </label>
              <label className="flex flex-col gap-1.5"><span className="field-label">Mot de passe</span>
                <input type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="input" required />
              </label>
              {error && <p role="alert" className="text-terracotta text-sm text-center">{error}</p>}
              <button type="submit" disabled={loading} className="btn btn-primary w-full mt-2">{loading ? "Connexion…" : "Se connecter"}</button>
            </form>
          ) : (
            <form onSubmit={handleTotp} className="flex flex-col gap-4">
              <p className="text-sm text-ink-soft text-center">Entrez le code de votre application d’authentification.</p>
              <label className="flex flex-col gap-1.5"><span className="field-label text-center">Code à 6 chiffres</span>
                <input type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={totp} onChange={(e) => setTotp(e.target.value)} className="input text-center tracking-[0.4em]" maxLength={6} required />
              </label>
              {error && <p role="alert" className="text-terracotta text-sm text-center">{error}</p>}
              <button type="submit" disabled={loading} className="btn btn-primary w-full mt-2">{loading ? "Vérification…" : "Vérifier"}</button>
            </form>
          )}
          <p className="text-center text-sm text-muted">Pas encore de compte ? <Link href="/inscription" className="text-ink link-underline hover:text-terracotta">Créer mon compte</Link></p>
        </div>
      </div>
    </main>
  );
}
