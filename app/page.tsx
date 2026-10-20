"use client";
import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Eye, EyeOff, Mail, Lock, Megaphone, Users, BarChart3, Shield } from "lucide-react";
import Image from "next/image";

const FEATURES = [
  { icon: Megaphone, text: "Gestion complète des campagnes" },
  { icon: Users,     text: "Suivi des prestataires terrain" },
  { icon: BarChart3, text: "Tableaux de bord en temps réel" },
  { icon: Shield,    text: "Contrôle d'accès par rôle" },
];

export default function LoginPage() {
  const [email, setEmail]           = useState("");
  const [password, setPassword]     = useState("");
  const [showPwd, setShowPwd]       = useState(false);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState("");
  const { login } = useAuth();
  const searchParams = useSearchParams();

  // Toast affiché quand proxy.ts redirige ici suite à une session expirée (route protégée visitée
  // sans token valide, voir /dashboard/:path* dans proxy.ts).
  useEffect(() => {
    if (searchParams.get("authError")) {
      toast.error("Session expirée. Veuillez vous reconnecter.");
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const success = await login(email, password);
      if (success) {
        toast.success("Connexion réussie. Bienvenue sur CampTrack !");
      } else {
        setError("Email ou mot de passe incorrect.");
        toast.error("Identifiants invalides !");
      }
    } catch (err) {
      // login() lève une erreur avec un message affichable quand les tentatives sont bloquées (429)
      const message = err instanceof Error && err.message ? err.message : "Une erreur est survenue. Réessayez.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      <ToastContainer position="top-right" autoClose={3000} />

      {/* ── PANNEAU GAUCHE — branding ── */}
      <div className="hidden lg:flex lg:w-[45%] flex-col justify-between p-12 relative overflow-hidden bg-[#0f0f1a]">

        {/* Cercles décoratifs */}
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#d61353]/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-[#d61353]/10 blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-[#d61353]/5 blur-3xl pointer-events-none" />

        {/* Logo + nom */}
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[#d61353] flex items-center justify-center shadow-lg shadow-[#d61353]/30">
              <Megaphone className="w-5 h-5 text-white" />
            </div>
            <span className="text-white text-xl font-bold tracking-tight">CampTrack</span>
          </div>
          <p className="text-gray-500 text-xs">Réseau Pub · Plateforme de gestion</p>
        </div>

        {/* Titre central */}
        <div className="relative z-10 space-y-6">
          <div>
            <h1 className="text-4xl font-bold text-white leading-tight">
              Pilotez vos campagnes<br />
              <span className="text-[#d61353]">en toute simplicité.</span>
            </h1>
            <p className="mt-4 text-gray-400 text-sm leading-relaxed max-w-sm">
              Une plateforme centralisée pour gérer vos prestataires,
              suivre vos campagnes et analyser vos performances terrain.
            </p>
          </div>

          {/* Features */}
          <ul className="space-y-3">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-[#d61353]/15 border border-[#d61353]/20 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5 text-[#d61353]" />
                </div>
                <span className="text-gray-300 text-sm">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer gauche */}
        <p className="relative z-10 text-gray-600 text-xs">
          © {new Date().getFullYear()} CampTrack · Réseau Pub
        </p>
      </div>

      {/* ── PANNEAU DROIT — formulaire ── */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 bg-gray-50 dark:bg-gray-950">

        <div className="w-full max-w-[400px] space-y-8">

          {/* Logo image (mobile + desktop droit) */}
          <div className="flex flex-col items-center gap-3">
            <div className="lg:hidden w-10 h-10 rounded-xl bg-[#d61353] flex items-center justify-center shadow-lg shadow-[#d61353]/30 mb-1">
              <Megaphone className="w-5 h-5 text-white" />
            </div>
            <Image
              src="/images/logo-black.webp"
              alt="CampTrack"
              width={160}
              height={50}
              className="object-contain dark:invert"
              priority
            />
          </div>

          {/* Titre formulaire */}
          <div className="text-center">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
              Bienvenue
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Connectez-vous à votre espace de gestion
            </p>
          </div>

          {/* Formulaire */}
          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Champ Email */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Adresse email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(""); }}
                  placeholder="exemple@reseaupub.com"
                  required
                  autoComplete="email"
                  className={`
                    pl-10 h-11
                    bg-white dark:bg-gray-900
                    border-gray-200 dark:border-gray-700
                    focus:border-[#d61353] focus:ring-[#d61353]/20
                    ${error ? "border-red-400 dark:border-red-500" : ""}
                  `}
                />
              </div>
            </div>

            {/* Champ Mot de passe */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  type={showPwd ? "text" : "password"}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(""); }}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                  className={`
                    pl-10 pr-11 h-11
                    bg-white dark:bg-gray-900
                    border-gray-200 dark:border-gray-700
                    focus:border-[#d61353] focus:ring-[#d61353]/20
                    ${error ? "border-red-400 dark:border-red-500" : ""}
                  `}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                  tabIndex={-1}
                  aria-label={showPwd ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Message d'erreur */}
            {error && (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
              </div>
            )}

            {/* Bouton connexion */}
            <Button
              type="submit"
              loading={loading}
              className="w-full h-11 bg-[#d61353] hover:bg-[#b01044] text-white font-semibold rounded-lg shadow-md shadow-[#d61353]/20 hover:shadow-[#d61353]/30 transition-all duration-200"
            >
              {loading ? "Connexion en cours..." : "Se connecter"}
            </Button>

          </form>

          {/* Footer */}
          <p className="text-center text-xs text-gray-400 dark:text-gray-600">
            © {new Date().getFullYear()} CampTrack · Réseau Pub
          </p>

        </div>
      </div>
    </div>
  );
}
