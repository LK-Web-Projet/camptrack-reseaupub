import VideoResultats from "@/components/videos/VideoResultats";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VideoResultats id_video={id} />;
}
