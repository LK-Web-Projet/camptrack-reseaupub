import DetailDysfonctionnement from "@/components/dysfonctionnements/DetailDysfonctionnement"

interface Props {
  params: Promise<{ id: string }>
}

export default async function DysfonctionnementDetailPage({ params }: Props) {
  const { id } = await params
  return (
    <div>
      <DetailDysfonctionnement id={id} />
    </div>
  )
}
