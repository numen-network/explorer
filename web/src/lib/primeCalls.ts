import {withCallViews, type ArgNode} from './args'
import {markArgs} from './argMarks'
import type {AccountRef, CallRef, PrimeCallRawRow} from './gql'

export type PrimeCallTarget =
    | {kind: 'none'}
    | {kind: 'referendum'; index: number; title: string | null}
    | {kind: 'bounty'; index: number; title: string | null}
    | {kind: 'childBounty'; parentIndex: number; childIndex: number; parentTitle: string | null}
    | {kind: 'spend'; index: number; referendum: {index: number; title: string | null} | null}
    | {kind: 'registrar'; index: number | null; account: AccountRef | null | undefined}
    | {kind: 'exempt'; id: string; acc?: AccountRef; exempt: boolean}
    | {kind: 'authority'; id: string; acc?: AccountRef; suffix: string | null}
    | {kind: 'account'; id: string; acc?: AccountRef}
    | {kind: 'username'; name: string}
    | {kind: 'code'; hash: string}

export interface PrimeCallView {
    id: string
    pallet: string
    method: string
    within: CallRef | null
    extrinsicId: string | null
    signer: AccountRef | null
    timestamp: string
    success: boolean | null
    args: unknown
    view: ArgNode | null
    target: PrimeCallTarget
}

const NONE_TARGET: PrimeCallTarget = {kind: 'none'}

const fieldOf = (view: ArgNode | null, name: string) => (view?.kind === 'fields' ? view.fields.find(([k]) => k === name)?.[1] : undefined)

function accountOf(node: ArgNode | undefined): Extract<ArgNode, {kind: 'account'}> | undefined {
    let cur: ArgNode | null | undefined = node
    while (cur?.kind === 'variant') cur = cur.inner
    return cur?.kind === 'account' ? cur : undefined
}

const textOf = (node: ArgNode | undefined) => (node?.kind === 'text' || node?.kind === 'plain' ? node.text : null)

function targetOf(row: PrimeCallRawRow & {view: ArgNode | null}, submitted: Extract<ArgNode, {kind: 'referendum'}> | null): PrimeCallTarget {
    switch (`${row.pallet}.${row.method}`) {
        case 'Prime.set_key': {
            const a = accountOf(fieldOf(row.view, 'new'))
            return a ? {kind: 'account', id: a.id, acc: a.acc as AccountRef | undefined} : NONE_TARGET
        }
        case 'Prime.upgrade': {
            const c = fieldOf(row.view, 'code')
            return c?.kind === 'hex' && c.hash ? {kind: 'code', hash: c.hash} : NONE_TARGET
        }
        case 'Prime.remove_registrar':
        case 'Identity.remove_registrar': {
            const reg = fieldOf(row.view, 'index')
            return reg?.kind === 'registrar' ? {kind: 'registrar', index: reg.index, account: reg.account} : NONE_TARGET
        }
        case 'Identity.add_registrar': {
            const a = accountOf(fieldOf(row.view, 'account'))
            const ev = row.events.find(e => e.pallet === 'Identity' && e.method === 'RegistrarAdded')
            const idx = typeof (ev?.args as {registrarIndex?: unknown})?.registrarIndex === 'number' ? (ev!.args as {registrarIndex: number}).registrarIndex : null
            const account: AccountRef | undefined = a ? ((a.acc as AccountRef | undefined) ?? {id: a.id, identityDisplay: null}) : undefined
            return idx != null || account ? {kind: 'registrar', index: idx, account} : NONE_TARGET
        }
        case 'Identity.kill_identity': {
            const a = accountOf(fieldOf(row.view, 'target'))
            return a ? {kind: 'account', id: a.id, acc: a.acc as AccountRef | undefined} : NONE_TARGET
        }
        case 'Identity.add_username_authority':
        case 'Identity.remove_username_authority': {
            const a = accountOf(fieldOf(row.view, 'authority'))
            return a ? {kind: 'authority', id: a.id, acc: a.acc as AccountRef | undefined, suffix: textOf(fieldOf(row.view, 'suffix'))} : NONE_TARGET
        }
        case 'Identity.kill_username': {
            const name = textOf(fieldOf(row.view, 'username'))
            return name ? {kind: 'username', name} : NONE_TARGET
        }
        case 'Validator.set_stake_exempt': {
            const a = accountOf(fieldOf(row.view, 'who'))
            const exempt = Boolean((row.args as {exempt?: unknown})?.exempt)
            return a ? {kind: 'exempt', id: a.id, acc: a.acc as AccountRef | undefined, exempt} : NONE_TARGET
        }
        case 'Referenda.submit':
            return submitted ? {kind: 'referendum', index: submitted.index, title: submitted.title ?? null} : NONE_TARGET
        case 'Referenda.cancel':
        case 'Referenda.kill': {
            const ref = fieldOf(row.view, 'index')
            return ref?.kind === 'referendum' ? {kind: 'referendum', index: ref.index, title: ref.title ?? null} : NONE_TARGET
        }
        case 'Treasury.void_spend':
        case 'Treasury.remove_approval': {
            const s = fieldOf(row.view, row.method === 'void_spend' ? 'index' : 'proposalId')
            return s?.kind === 'spend' ? {kind: 'spend', index: s.index, referendum: s.referendum ?? null} : NONE_TARGET
        }
        case 'Bounties.close_bounty':
        case 'Bounties.unassign_curator': {
            const b = fieldOf(row.view, 'bountyId')
            return b?.kind === 'bounty' ? {kind: 'bounty', index: b.index, title: b.title ?? null} : NONE_TARGET
        }
        case 'ChildBounties.close_child_bounty':
        case 'ChildBounties.unassign_curator': {
            const p = fieldOf(row.view, 'parentBountyId')
            const childIndex = Number((row.args as {childBountyId?: unknown})?.childBountyId)
            return p?.kind === 'bounty' && Number.isFinite(childIndex) ? {kind: 'childBounty', parentIndex: p.index, childIndex, parentTitle: p.title ?? null} : NONE_TARGET
        }
        default:
            return NONE_TARGET
    }
}

export async function primeCallViews(rows: PrimeCallRawRow[]): Promise<PrimeCallView[]> {
    const decoded = withCallViews(rows)
    const submitted = decoded.map(r => {
        if (r.pallet !== 'Referenda' || r.method !== 'submit') return null
        const ev = r.events.find(e => e.pallet === 'Referenda' && e.method === 'Submitted')
        const index = (ev?.args as {index?: unknown})?.index
        return typeof index === 'number' ? ({kind: 'referendum', index} as Extract<ArgNode, {kind: 'referendum'}>) : null
    })
    await markArgs([...decoded.map(r => r.view), ...submitted])
    return decoded.map((r, i) => ({
        id: r.id,
        pallet: r.pallet,
        method: r.method,
        within: r.extrinsic && r.address.length > 0 ? {pallet: r.extrinsic.pallet, method: r.extrinsic.method} : null,
        extrinsicId: r.extrinsic?.id ?? null,
        signer: r.extrinsic?.signer ?? null,
        timestamp: r.block.timestamp,
        success: r.success,
        args: r.args,
        view: r.view,
        target: targetOf(r, submitted[i]),
    }))
}
