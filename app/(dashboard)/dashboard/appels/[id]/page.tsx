import DetailAppel from "@/components/appels/DetailAppel"

interface Props {
  params: Promise<{ id: string }>
}

export default async function AppelDetailPage({ params }: Props) {
  const { id } = await params
  return (
    <div>
      <DetailAppel id={id} />
    </div>
  )
}
