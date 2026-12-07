import ScrollStrip from '@/components/ScrollStrip'
import SegmentedControl from '@/components/SegmentedControl'
import type {Delegate} from '@/lib/gql'
import DelegatedVoteHistory from './DelegatedVoteHistory'
import DelegatedVotes from './DelegatedVotes'
import DelegationHistory from './DelegationHistory'
import Delegations from './Delegations'
import Delegators from './Delegators'
import DelegatorTracks from './DelegatorTracks'
import {DelegateTile} from './DelegateTile'
import type {Delegation} from './delegates'
import {tabHref, type TabCtx} from './shared'
import VoteHistory from './VoteHistory'
import Votes from './Votes'
import VotingHead from './VotingHead'
import type {Voting} from './VotingTile'

export type AccountVotesView = 'direct' | 'direct-history' | 'delegated' | 'delegated-history'
export type AccountDelegatorsView = 'delegators' | 'tracks' | 'history'
export type AccountDelegationsView = 'active' | 'history'

export interface AccountVoteCounts {
    direct: number
    directHistory: number
    delegated: number
    delegatedHistory: number
}

export async function AccountVotesPanel({
    hex,
    addr,
    chain,
    sp,
    voting,
    counts,
    view,
}: TabCtx & {voting: Voting; counts: AccountVoteCounts; view?: string}) {
    const options: [AccountVotesView, string][] = []
    if (counts.direct > 0) options.push(['direct', 'Direct'])
    if (counts.directHistory > 0) options.push(['direct-history', 'Direct history'])
    if (counts.delegated > 0) options.push(['delegated', 'Delegated'])
    if (counts.delegatedHistory > 0) options.push(['delegated-history', 'Delegated history'])

    const first = options[0][0]
    const active = options.find(([k]) => k === view)?.[0] ?? first
    const hrefFor = (v: AccountVotesView, extra: Record<string, string | number> = {}) =>
        tabHref(addr, 'votes', {...(v === first ? {} : {view: v}), ...extra})

    return (
        <>
            <VotingHead hex={hex} chain={chain} voting={voting} />
            {options.length > 1 && (
                <div className="mb-3">
                    <ScrollStrip look="bar" className="max-w-full">
                        <SegmentedControl
                            aria-label="Votes view"
                            options={options.map(([k, label]) => ({label, href: hrefFor(k), active: k === active}))}
                        />
                    </ScrollStrip>
                </div>
            )}
            {active === 'direct' && <Votes hex={hex} addr={addr} chain={chain} sp={sp} voting={voting} showHead={false} viewHref={extra => hrefFor('direct', extra)} />}
            {active === 'direct-history' && <VoteHistory hex={hex} addr={addr} chain={chain} sp={sp} voting={voting} showHead={false} viewHref={hrefFor('direct-history')} />}
            {active === 'delegated' && <DelegatedVotes hex={hex} addr={addr} chain={chain} sp={sp} voting={voting} showHead={false} viewHref={extra => hrefFor('delegated', extra)} />}
            {active === 'delegated-history' && <DelegatedVoteHistory hex={hex} addr={addr} chain={chain} sp={sp} voting={voting} showHead={false} viewHref={hrefFor('delegated-history')} />}
        </>
    )
}

export async function AccountDelegatorsPanel({
    hex,
    addr,
    chain,
    sp,
    delegate,
    historyCount,
    view,
}: TabCtx & {delegate: Delegate | null; historyCount: number; view?: string}) {
    const options: [AccountDelegatorsView, string][] = []
    if (delegate != null) {
        options.push(['delegators', 'Delegators'])
        options.push(['tracks', 'Tracks'])
    }
    if (historyCount > 0) options.push(['history', 'History'])

    const first = options[0][0]
    const active = options.find(([k]) => k === view)?.[0] ?? first
    const hrefFor = (v: AccountDelegatorsView) => tabHref(addr, 'delegators', v === first ? {} : {view: v})

    return (
        <>
            {delegate != null && <DelegateTile delegate={delegate} chain={chain} />}
            {options.length > 1 && (
                <div className="mb-3">
                    <SegmentedControl
                        aria-label="Delegators view"
                        options={options.map(([k, label]) => ({label, href: hrefFor(k), active: k === active}))}
                    />
                </div>
            )}
            {active === 'delegators' && delegate != null && <Delegators hex={hex} addr={addr} chain={chain} sp={sp} delegate={delegate} showTile={false} />}
            {active === 'tracks' && delegate != null && <DelegatorTracks hex={hex} addr={addr} chain={chain} sp={sp} delegate={delegate} showTile={false} />}
            {active === 'history' && <DelegationHistory hex={hex} addr={addr} chain={chain} sp={sp} dir="in" slug="delegators" viewHref={hrefFor('history')} />}
        </>
    )
}

export async function AccountDelegationsPanel({
    hex,
    addr,
    chain,
    sp,
    delegations,
    historyCount,
    view,
}: TabCtx & {delegations: Delegation[]; historyCount: number; view?: string}) {
    const options: [AccountDelegationsView, string][] = []
    if (delegations.length > 0) options.push(['active', 'Active'])
    if (historyCount > 0) options.push(['history', 'History'])

    const first = options[0][0]
    const active = options.find(([k]) => k === view)?.[0] ?? first
    const hrefFor = (v: AccountDelegationsView) => tabHref(addr, 'delegations', v === first ? {} : {view: v})

    return (
        <>
            {options.length > 1 && (
                <div className="mb-3">
                    <SegmentedControl
                        aria-label="Delegations view"
                        options={options.map(([k, label]) => ({label, href: hrefFor(k), active: k === active}))}
                    />
                </div>
            )}
            {active === 'active' && <Delegations hex={hex} addr={addr} chain={chain} sp={sp} delegations={delegations} />}
            {active === 'history' && <DelegationHistory hex={hex} addr={addr} chain={chain} sp={sp} dir="out" slug="delegations" viewHref={hrefFor('history')} />}
        </>
    )
}
