import ProtectedRoute from "@/components/ProtectedRoute";
import DetailLot from "@/components/paiements/lots/DetailLot";

interface LotPageProps {
  params: Promise<{ id: string }>;
}

export default async function LotPaiementPage({ params }: LotPageProps) {
  const { id } = await params;

  return (
    <ProtectedRoute permission="page.paiements">
      <DetailLot id={id} />
    </ProtectedRoute>
  );
}
