"use client";

import { famillesCompatibles } from "@/lib/business/familleService";

export interface ServiceOption {
  id_service: string;
  nom: string;
  code?: string;
  famille?: string;
}

interface ServicesSecondairesFieldProps {
  services: ServiceOption[];
  idServicePrincipal: string;
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}

/** Services compatibles avec le service principal (même famille, principal exclu). */
export function servicesCompatibles(services: ServiceOption[], idServicePrincipal: string): ServiceOption[] {
  const principal = services.find((s) => s.id_service === idServicePrincipal);
  if (!principal) return [];
  return services.filter(
    (s) => s.id_service !== principal.id_service && famillesCompatibles(principal.famille ?? "", s.famille ?? "")
  );
}

// Cases à cocher des services secondaires : seuls les services de la même famille que le service
// principal sont proposés (la même règle est revérifiée côté API).
export default function ServicesSecondairesField({ services, idServicePrincipal, value, onChange, disabled }: ServicesSecondairesFieldProps) {
  if (!idServicePrincipal) return null;
  const principal = services.find((s) => s.id_service === idServicePrincipal);
  const compatibles = servicesCompatibles(services, idServicePrincipal);

  const basculer = (id: string, coche: boolean) =>
    onChange(coche ? [...new Set([...value, id])] : value.filter((v) => v !== id));

  return (
    <div>
      <label className="block text-sm font-medium mb-1">Services secondaires</label>
      {compatibles.length === 0 ? (
        <p className="text-xs text-gray-400">
          Aucun autre service de la famille {principal?.famille ?? "—"} : ce prestataire reste réservé à son service principal.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {compatibles.map((s) => {
              const coche = value.includes(s.id_service);
              return (
                <label
                  key={s.id_service}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm cursor-pointer transition ${
                    coche
                      ? "border-[#d61353]/50 bg-[#d61353]/5 text-gray-900 dark:text-white"
                      : "border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300"
                  } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-[#d61353]"
                    checked={coche}
                    disabled={disabled}
                    onChange={(e) => basculer(s.id_service, e.target.checked)}
                  />
                  {s.nom}
                  {s.code && <span className="text-xs font-mono text-gray-400">{s.code}</span>}
                </label>
              );
            })}
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Le prestataire pourra aussi être affecté aux campagnes de ces services (famille {principal?.famille}).
          </p>
        </>
      )}
    </div>
  );
}
