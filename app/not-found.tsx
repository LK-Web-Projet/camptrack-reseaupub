import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6 dark:bg-gray-900">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800">
          <SearchX className="h-6 w-6 text-gray-500" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-[#d61353]">Erreur 404</p>
        <h1 className="mt-1 text-xl font-bold text-gray-900 dark:text-white">Page introuvable</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
          Le lien est peut-être ancien, ou l&apos;élément a été supprimé.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-9 items-center justify-center rounded-lg bg-[#d61353] px-4 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
        >
          Retour à l&apos;accueil
        </Link>
      </div>
    </div>
  );
}
