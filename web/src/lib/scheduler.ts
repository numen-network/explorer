import type {TreeCall} from '@/components/CallTree'
import {dispatchErrorName, withScheduledCallViews} from './args'
import {markArgs} from './argMarks'
import {accountRefs, specVersionAt, type AccountRef, type CallCount, type ProposalNode, type ScheduledTaskRow} from './gql'
import {originName} from './referendum'
import {variantName, variantValue} from './variant'

export interface ScheduledTaskView {
    id: string
    when: number
    index: number
    status: string
    name: string | null
    priority: number | null
    originLabel: string | null
    originAccount: AccountRef | null
    callHash: string | null
    callPallet: string | null
    callMethod: string | null
    leaves: CallCount[] | null
    calls: TreeCall[]
    period: number | null
    repetitions: number | null
    scheduledBlock: number
    endedBlock: number | null
    endedAt: string | null
    failed: boolean
    error: string | null
    periodicFailed: boolean
    retryFailed: boolean
    referendum: {index: number; title: string | null} | null
}

function signedAccountId(origin: unknown): string | null {
    if (variantName(origin) !== 'system') return null
    const inner = variantValue(origin)
    const who = variantName(inner) === 'Signed' ? variantValue(inner) : null
    return typeof who === 'string' ? who : null
}

function proposalLeaves(nodes: ProposalNode[] | null): CallCount[] | null {
    if (!nodes || nodes.length <= 1) return null
    const counts = new Map<string, CallCount>()
    nodes.forEach((n, i) => {
        if (n.address.length === 0 || (nodes[i + 1]?.address.length ?? 0) > n.address.length) return
        const key = `${n.pallet}.${n.method}`
        counts.set(key, {pallet: n.pallet, method: n.method, count: (counts.get(key)?.count ?? 0) + 1})
    })
    return counts.size > 0 ? [...counts.values()] : null
}

export async function scheduledTaskViews(rows: ScheduledTaskRow[]): Promise<ScheduledTaskView[]> {
    if (rows.length === 0) return []
    const specs = new Map<number, Promise<number | null>>()
    const specAt = (height: number) => {
        let p = specs.get(height)
        if (!p) specs.set(height, (p = specVersionAt(height)))
        return p
    }
    const signedIds = [...new Set(rows.flatMap(r => {
        const who = signedAccountId(r.origin)
        return who ? [who] : []
    }))]
    const {accounts} = signedIds.length > 0 ? await accountRefs(signedIds) : {accounts: [] as AccountRef[]}
    const known = new Map(accounts.map(a => [a.id, a]))
    const views = await Promise.all(
        rows.map(async r => {
            const callSpec = r.calls ? await specAt(r.preimage?.notedBlock ?? r.scheduledBlock) : null
            const calls = r.calls ? withScheduledCallViews(r.calls, callSpec, r.id) : []
            const failed = r.status === 'Dispatched' && variantName(r.result) === 'Err'
            const errSpec = failed && r.endedBlock != null ? await specAt(r.endedBlock) : null
            const error = failed ? dispatchErrorName(variantValue(r.result), errSpec) : null
            const who = signedAccountId(r.origin)
            return {
                id: r.id,
                when: r.when,
                index: r.index,
                status: r.status,
                name: r.name,
                priority: r.priority,
                originLabel: who ? null : originName(r.origin),
                originAccount: who ? (known.get(who) ?? {id: who, identityDisplay: null}) : null,
                callHash: r.callHash,
                callPallet: r.callPallet,
                callMethod: r.callMethod,
                leaves: proposalLeaves(r.calls),
                calls,
                period: r.period,
                repetitions: r.repetitions,
                scheduledBlock: r.scheduledBlock,
                endedBlock: r.endedBlock,
                endedAt: r.endedAt,
                failed,
                error,
                periodicFailed: r.periodicFailed,
                retryFailed: r.retryFailed,
                referendum: r.referendum,
            }
        })
    )
    await markArgs(views.flatMap(v => v.calls.map(c => c.view)))
    return views
}
