import {atomResponse, buildReferendumFeed, FEED_LIMIT} from '@/lib/atom'
import {chainDbHead, chainProps} from '@/lib/chain'
import {referendumFeedData} from '@/lib/gql'
import {parseInt32} from '@/lib/route'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: {params: Promise<{index: string}>}) {
    const {index: rawIndex} = await context.params
    const index = parseInt32(rawIndex)
    if (index === null) return new Response('not found', {status: 404})
    const [chain, head, data] = await Promise.all([chainProps(), chainDbHead(), referendumFeedData(index, FEED_LIMIT)])
    const xml = buildReferendumFeed(data, chain, head)
    if (!xml) return new Response('not found', {status: 404})
    return atomResponse(xml)
}
