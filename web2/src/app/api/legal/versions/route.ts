import { NextResponse } from 'next/server'
import { getActiveLegalMetas, type LegalSlug } from '@/lib/legal'
import { LEGAL_DOCUMENTS } from '@/lib/profileMenu'

// Active version and effective date per document, as listed on mobile LegalPolicies.
export async function GET() {
  try {
    const data = await getActiveLegalMetas(LEGAL_DOCUMENTS.map((d) => d.slug as LegalSlug))
    return NextResponse.json(
      { success: true, data },
      { headers: { 'Cache-Control': 'public, max-age=300' } },
    )
  } catch {
    return NextResponse.json(
      { success: false, data: {} },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
