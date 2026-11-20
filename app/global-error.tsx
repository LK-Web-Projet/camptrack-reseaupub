"use client";

/**
 * Dernier filet : erreur dans le layout racine lui-même (providers). Ce composant remplace
 * tout le document, d'où le <html> et des styles en ligne (globals.css n'est plus chargé).
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fr">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f9fafb", color: "#111827" }}>
        <div role="alert" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ maxWidth: 420, textAlign: "center" }}>
            <h1 style={{ fontSize: 20, marginBottom: 8 }}>CampTrack ne s&apos;est pas chargé correctement</h1>
            <p style={{ fontSize: 14, color: "#4b5563" }}>Rechargez la page. Si le problème continue, contactez l&apos;administrateur.</p>
            <button
              type="button"
              onClick={reset}
              style={{ marginTop: 16, padding: "8px 16px", border: 0, borderRadius: 8, background: "#d61353", color: "#fff", fontWeight: 600, cursor: "pointer" }}
            >
              Réessayer
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
