import { NextResponse } from "next/server";

/**
 * La documentation OpenAPI (/api/docs, /api/docs/ui) décrit toute la surface de l'API.
 * Elle reste ouverte en développement ; en production elle n'est servie que si
 * ENABLE_API_DOCS=true (ex. le temps d'onboarder un partenaire), sinon 404.
 */
export function refusDocsApi(): NextResponse | null {
  const active = process.env.NODE_ENV !== "production" || process.env.ENABLE_API_DOCS === "true";
  return active ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
