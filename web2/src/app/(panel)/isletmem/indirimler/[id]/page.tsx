import CampaignEditor from '../CampaignEditor'

export default async function EditCampaign({ params }: { params: Promise<{ id: string }> }) {
  return <CampaignEditor campaignId={Number((await params).id)} />
}
