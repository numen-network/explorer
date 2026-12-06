import {atomResponse, buildGovernanceFeed, FEED_LIMIT} from '@/lib/atom'
import {chainDbHead, chainProps} from '@/lib/chain'
import {governanceFeedData} from '@/lib/gql'

export const dynamic = 'force-dynamic'

export async function GET() {
    const [chain, head, data] = await Promise.all([chainProps(), chainDbHead(), governanceFeedData(FEED_LIMIT)])
    return atomResponse(buildGovernanceFeed(data.referendums, chain, head))
}
