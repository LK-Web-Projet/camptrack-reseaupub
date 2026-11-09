"use client";

import { FAMILLES_SUGGEREES } from "@/lib/business/familleService";

interface FamilleServiceFieldProps {
  value: string;
  onChange: (value: string) => void;
  inputClassName: string;
  labelClassName: string;
}

// Saisie libre avec suggestions : une nouvelle famille peut être créée simplement en tapant son nom.
export default function FamilleServiceField({ value, onChange, inputClassName, labelClassName }: FamilleServiceFieldProps) {
  return (
    <div>
      <label className={labelClassName}>Famille de prestataires</label>
      <input
        type="text"
        name="famille"
        list="familles-service"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="POLYVALENT"
        maxLength={30}
        className={inputClassName}
      />
      <datalist id="familles-service">
        {FAMILLES_SUGGEREES.map((f) => <option key={f} value={f} />)}
      </datalist>
      <p className="text-xs text-gray-400 mt-1">
        Un prestataire ne peut avoir en service secondaire qu&apos;un service de la même famille. Donnez une famille
        propre (ex. TRICYCLE) aux services dont les prestataires ne doivent pas être partagés.
      </p>
    </div>
  );
}
