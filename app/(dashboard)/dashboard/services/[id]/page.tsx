import DetailService from "@/components/services/DetailService"

interface ServiceDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function ServiceDetailPage({ params }: ServiceDetailPageProps) {
  const { id } = await params

  return (
    <div>
      <DetailService id={id} />
    </div>
  )
}
