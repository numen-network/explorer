import {atomResponse, buildAccountFeed, FEED_LIMIT} from '@/lib/atom'
import {chainDbHead, chainProps} from '@/lib/chain'
import {isH256} from '@/lib/evm'
import {accountFeedData} from '@/lib/gql'
import {ss58TryDecode} from '@/lib/ss58'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: {params: Promise<{id: string}>}) {
    const {id} = await context.params
    const hex = isH256(id) ? id.toLowerCase() : ss58TryDecode(id)
    if (!hex) return new Response('not found', {status: 404})
    const [chain, head, data] = await Promise.all([chainProps(), chainDbHead(), accountFeedData(hex, FEED_LIMIT)])
    return atomResponse(buildAccountFeed(hex, data, chain, head))
}
