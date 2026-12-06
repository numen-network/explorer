import {atomResponse, buildGovernanceFeed, FEED_LIMIT} from '@/lib/atom'
import {chainDbHead, chainProps} from '@/lib/chain'
import {governanceFeedData} from '@/lib/gql'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: {params: Promise<{id: string}>}) {
    const {id} = await context.params
    if (!/^\d+$/.test(id)) return new Response('not found', {status: 404})
    const [chain, head, data] = await Promise.all([chainProps(), chainDbHead(), governanceFeedData(FEED_LIMIT, id)])
    if (!data.track) return new Response('not found', {status: 404})
    return atomResponse(buildGovernanceFeed(data.referendums, chain, head, data.track))
}
