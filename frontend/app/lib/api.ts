"use client";

export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

/**
 * Base utilisée pour l'envoi de photos, et pour elle seule.
 *
 * Les appels ordinaires passent par le proxy de Next (/api/*), ce qui évite
 * tout CORS. Mais ce proxy retamponne le corps de la requête : mesuré en
 * production le 16/12/2026, un JPEG de 20 Mo met 31 s et finit en 500, alors
 * que le même fichier envoyé directement au backend passe en 4,8 s. Un
 * photographe qui dépose des fichiers de reflex touchait donc le mur à tous
 * les coups.
 *
 * On adresse donc le backend en direct pour les envois. Son CORS autorise déjà
 * l'origine du site (APP_URL). Sans la variable, on retombe sur le proxy :
 * c'est le cas du développement local, où les tailles sont modestes.
 */
export const UPLOAD_API = process.env.NEXT_PUBLIC_DIRECT_API_URL || API;

export function getToken() {
  try { return localStorage.getItem("token") ?? ""; } catch { return ""; }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** Appel API authentifié. Redirige vers la connexion si le jeton est invalide. */
export async function api<T = unknown>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body = init.body;
  if (init.json !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(init.json); }
  const res = await fetch(`${API}${path}`, { ...init, headers, body });
  if (res.status === 401 && typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) {
    localStorage.removeItem("token");
    window.location.href = "/admin/login";
    throw new ApiError(401, "Session expirée");
  }
  if (!res.ok) {
    let msg = res.statusText;
    try { const d = await res.json(); msg = Array.isArray(d.message) ? d.message.join(", ") : d.message ?? msg; } catch {}
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export function formatDate(d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) {
  if (!d) return "";
  return new Date(d).toLocaleDateString("fr-FR", opts);
}

/** Heure seule (toLocaleDateString imprime la date même si on ne demande que l'heure). */
export function formatTime(d: string | Date | null | undefined) {
  if (!d) return "";
  return new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export function daysLeft(d: string | null | undefined) {
  if (!d) return null;
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);
}

export function euros(n: number) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
}
