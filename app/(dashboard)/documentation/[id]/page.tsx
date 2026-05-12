import DetailDocument from "@/components/documentation/DetailDocument"

interface Props {
  params: Promise<{ id: string }>
}

export default async function DocumentDetailPage({ params }: Props) {
  const { id } = await params
  return (
    <div>
      <DetailDocument id={id} />
    </div>
  )
}
