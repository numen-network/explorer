import {atomResponse, buildTreasuryFeed, FEED_LIMIT} from '@/lib/atom'
import {chainDbHead, chainProps} from '@/lib/chain'
import {treasuryFeedData} from '@/lib/gql'

export const dynamic = 'force-dynamic'

export async function GET() {
    const [chain, head, data] = await Promise.all([chainProps(), chainDbHead(), treasuryFeedData(FEED_LIMIT)])
    return atomResponse(buildTreasuryFeed(data, chain, head))
}
