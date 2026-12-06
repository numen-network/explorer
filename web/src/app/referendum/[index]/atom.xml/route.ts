import {atomResponse, buildReferendumFeed, FEED_LIMIT} from '@/lib/atom'
import {chainDbHead, chainProps} from '@/lib/chain'
import {referendumFeedData} from '@/lib/gql'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: {params: Promise<{index: string}>}) {
    const {index} = await context.params
    if (!/^\d+$/.test(index)) return new Response('not found', {status: 404})
    const [chain, head, data] = await Promise.all([chainProps(), chainDbHead(), referendumFeedData(Number(index), FEED_LIMIT)])
    const xml = buildReferendumFeed(data, chain, head)
    if (!xml) return new Response('not found', {status: 404})
    return atomResponse(xml)
}
