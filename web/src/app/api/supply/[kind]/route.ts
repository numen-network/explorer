import {fmtDecimal} from '@/lib/format'
import {supplyData, type SupplyData} from '@/lib/gql'

const KINDS: Record<string, (data: SupplyData) => bigint | null> = {
    total: ({blocks}) => (blocks[0] ? BigInt(blocks[0].issuanceTotal) : null),
    active: ({blocks}) => (blocks[0] ? BigInt(blocks[0].issuanceTotal) - BigInt(blocks[0].issuanceInactive) : null),
    transferable: ({dailyStats}) => (dailyStats[0] ? BigInt(dailyStats[0].issuanceTransferable) - BigInt(dailyStats[0].issuanceInactive) : null),
}

export async function GET(_request: Request, {params}: {params: Promise<{kind: string}>}) {
    const pick = KINDS[(await params).kind]
    if (!pick) return new Response('not found', {status: 404})
    const data = await supplyData().catch(() => null)
    const decimals = data?.chainInfos[0]?.decimals
    const planck = data && pick(data)
    if (decimals == null || planck == null) return new Response('service unavailable', {status: 503})
    return new Response(fmtDecimal(planck, decimals), {
        headers: {'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store'},
    })
}
