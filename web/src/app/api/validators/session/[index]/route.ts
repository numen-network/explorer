import {sessionBreakdown} from '@/lib/gql'
import {parseInt32} from '@/lib/route'

/** Load the sitting validators and payouts for one expanded session. */
export async function GET(_request: Request, context: {params: Promise<{index: string}>}) {
    const index = parseInt32((await context.params).index)
    if (index == null) return Response.json({error: 'invalid'}, {status: 400})
    const session = await sessionBreakdown(index)
    if (!session) return Response.json({error: 'not_found'}, {status: 404})
    return Response.json(session)
}
