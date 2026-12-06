import {generateAtomFeed, type AtomFeed} from 'feedsmith'
import {shortAddr} from '@/components/AddressText'
import {rawSteps, type RawStep} from '@/components/timeline'
import type {ChainProps, DbHead} from '@/lib/chain'
import {CONFIG, datedOrGenesis, wellKnownAccount} from '@/lib/config'
import {convictionLabel, decisionOf, type VoteShape} from '@/lib/conviction'
import {camelLabel, extrinsicPath, fmtApprox, fmtBalance, fmtInt, shortHash, trackLabel} from '@/lib/format'
import type {
    AccountFeedData,
    AccountRef,
    FeedBountyRow,
    FeedChildBountyEventRow,
    FeedMetadataActionRow,
    FeedReferendumRow,
    FeedTrackInfo,
    FeedTreasuryEventRow,
    FeedTreasuryRemovalRow,
    FeedVotingActionRow,
    MultisigStep,
    ReferendumFeedData,
    TreasuryFeedData,
} from '@/lib/gql'
import {identityLabel} from '@/lib/identity'
import {siteUrl, stripMarkdown, truncateText} from '@/lib/metadata'
import {ss58Encode} from '@/lib/ss58'

export const FEED_LIMIT = 50

const ZERO_H160 = '0x0000000000000000000000000000000000000000'
const SUMMARY_DESC_MAX = 240
const TITLE_MAX = 80

// XML 1.0 forbids C0 control chars except tab, LF, CR, plus FFFE/FFFF and lone surrogates
const XML_ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g

function cleanXml(s: string): string {
    return s.replace(XML_ILLEGAL, '')
}

const xmlText = (value: string): AtomFeed.Text => ({value: cleanXml(value)})

const joinParts = (...parts: (string | null | undefined | false)[]) =>
    parts.filter((p): p is string => Boolean(p)).join(' · ')

export function atomResponse(xml: string): Response {
    return new Response(xml, {
        headers: {
            'content-type': 'application/atom+xml; charset=utf-8',
            'cache-control': 'no-store',
        },
    })
}

interface Candidate {
    sortMs: number
    sortBlock: number
    sortKey: string
    entry: AtomFeed.Entry<Date, true>
}

interface FeedShell {
    selfPath: string
    pagePath: string
    title: string
    subtitle: string
    entries: Candidate[]
    chain: ChainProps
    head: DbHead
}

function renderAtom({selfPath, pagePath, title, subtitle, entries, chain, head}: FeedShell): string {
    const base = siteUrl()
    const sorted = [...entries]
        .sort((a, b) => b.sortMs - a.sortMs || b.sortBlock - a.sortBlock || b.sortKey.localeCompare(a.sortKey))
        .slice(0, FEED_LIMIT)
        .map(c => c.entry)

    const fallbackIso = datedOrGenesis(head.timestamp, head.height, chain.evmChainId) ?? '1970-01-01T00:00:00Z'
    const updated = sorted[0]?.updated ?? new Date(fallbackIso)
    const selfHref = `${base}${selfPath}`
    const pageHref = `${base}${pagePath}`

    const feed: AtomFeed.Feed<Date, true> = {
        id: selfHref,
        title: xmlText(title),
        subtitle: xmlText(subtitle),
        updated,
        icon: `${base}/icon.svg`,
        generator: {text: 'Numen Explorer', uri: base},
        authors: [{name: 'Numen Explorer', uri: base}],
        links: [
            {href: selfHref, rel: 'self', type: 'application/atom+xml'},
            {href: pageHref, rel: 'alternate', type: 'text/html'},
        ],
        entries: sorted,
    }
    return generateAtomFeed(feed, {strict: true})
}

function actorName(acc: AccountRef | null | undefined, chain: Pick<ChainProps, 'ss58' | 'evmChainId' | 'treasuryAccount'>): string | null {
    if (!acc) return null
    return (
        identityLabel(acc) ??
        wellKnownAccount(acc.id, chain.evmChainId)?.label ??
        (acc.id === chain.treasuryAccount ? CONFIG.wellKnown.treasury.label : undefined) ??
        shortAddr(ss58Encode(acc.id, chain.ss58))
    )
}

function actorAuthor(acc: AccountRef | null | undefined, chain: Pick<ChainProps, 'ss58' | 'evmChainId' | 'treasuryAccount'>): AtomFeed.Person<true>[] | undefined {
    const name = actorName(acc, chain)
    if (!acc || !name) return undefined
    return [{name: cleanXml(name), uri: `${siteUrl()}/account/${ss58Encode(acc.id, chain.ss58)}`}]
}

function evmName(addr: string, chain: Pick<ChainProps, 'evmChainId' | 'nativeErc20' | 'symbol'>, zeroLabel: string): string {
    const low = addr.toLowerCase()
    if (low === ZERO_H160) return zeroLabel
    if (chain.nativeErc20 && low === chain.nativeErc20.toLowerCase()) return `${chain.symbol} (native)`
    return wellKnownAccount(low, chain.evmChainId)?.label ?? shortHash(low)
}

function referendumTitlePart(r: Pick<FeedReferendumRow, 'title' | 'proposalPallet' | 'proposalMethod'>): string | null {
    const raw = r.title?.trim()
    if (raw) return truncateText(raw, TITLE_MAX)
    if (r.proposalPallet && r.proposalMethod) return `${r.proposalPallet}.${r.proposalMethod}`
    return null
}

const GOVERNANCE_FEED_STEPS = new Set([
    'Referenda.Submitted',
    'Referenda.DecisionDepositPlaced',
    'Referenda.DecisionStarted',
    'Referenda.ConfirmStarted',
    'Referenda.ConfirmAborted',
    'Referenda.Confirmed',
    'Referenda.Rejected',
    'Referenda.TimedOut',
    'Referenda.Cancelled',
    'Referenda.Killed',
    'Scheduler.Dispatched',
    'Scheduler.CallUnavailable',
    'Scheduler.PermanentlyOverweight',
])

const REF_STEP_VERB: Record<string, string> = {
    'Referenda.Submitted': 'submitted',
    'Referenda.DecisionDepositPlaced': 'decision deposit placed',
    'Referenda.DecisionStarted': 'decision started',
    'Referenda.ConfirmStarted': 'confirm started',
    'Referenda.ConfirmAborted': 'confirm aborted',
    'Referenda.Confirmed': 'confirmed',
    'Referenda.Rejected': 'rejected',
    'Referenda.TimedOut': 'timed out',
    'Referenda.Cancelled': 'cancelled',
    'Referenda.Killed': 'killed',
    'Referenda.DepositSlashed': 'deposit slashed',
    'Referenda.SubmissionDepositRefunded': 'submission deposit refunded',
    'Referenda.DecisionDepositRefunded': 'decision deposit refunded',
    'Scheduler.Dispatched': 'executed',
    'Scheduler.CallUnavailable': 'call unavailable',
    'Scheduler.PermanentlyOverweight': 'permanently overweight',
}

function refStepVerb(step: RawStep): string {
    if (step.name === 'Scheduler.Dispatched' && step.error != null) return 'execution failed'
    return REF_STEP_VERB[step.name] ?? camelLabel(step.name.split('.')[1] ?? step.name).toLowerCase()
}

function refStepCandidate(r: FeedReferendumRow, step: RawStep, chain: ChainProps, idPrefix = ''): Candidate {
    const base = siteUrl()
    const verb = refStepVerb(step)
    const name = referendumTitlePart(r)
    const title = name ? `Referendum #${r.index} ${verb}: ${name}` : `Referendum #${r.index} ${verb}`
    const call = r.proposalPallet && r.proposalMethod ? `${r.proposalPallet}.${r.proposalMethod}` : null
    const descSnippet = step.name === 'Referenda.Submitted' && r.description ? truncateText(stripMarkdown(r.description), SUMMARY_DESC_MAX) : null
    const submitter = step.name === 'Referenda.Submitted' ? actorName(r.submitter, chain) : null
    const summary = joinParts(
        trackLabel(r.track.name),
        `Block #${fmtInt(step.block)}`,
        submitter ? `By ${submitter}` : null,
        r.proposalAmount ? fmtBalance(r.proposalAmount, chain.decimals, chain.symbol) : null,
        call,
        step.error ? `Error ${step.error}` : null,
        step.byReferendum != null ? `By Referendum #${step.byReferendum}` : null,
        descSnippet
    )
    const date = new Date(step.timestamp)
    return {
        sortMs: date.getTime(),
        sortBlock: step.block,
        sortKey: `${step.event}:ref:${r.index}`,
        entry: {
            id: `${base}/referendum/${r.index}#${idPrefix}${step.event}`,
            title: xmlText(title),
            updated: date,
            published: date,
            links: [{href: `${base}/referendum/${r.index}`, rel: 'alternate', type: 'text/html'}],
            authors: step.name === 'Referenda.Submitted' ? actorAuthor(r.submitter, chain) : undefined,
            categories: [
                {term: r.track.name, label: cleanXml(trackLabel(r.track.name))},
                {term: step.name, label: cleanXml(verb)},
            ],
            summary: xmlText(summary),
        },
    }
}

export function buildGovernanceFeed(referendums: FeedReferendumRow[], chain: ChainProps, head: DbHead, track?: FeedTrackInfo): string {
    const entries: Candidate[] = []
    for (const r of referendums) {
        for (const step of rawSteps(r.timeline)) {
            if (!GOVERNANCE_FEED_STEPS.has(step.name)) continue
            entries.push(refStepCandidate(r, step, chain))
        }
    }
    const label = track ? trackLabel(track.name) : null
    return renderAtom({
        selfPath: track ? `/governance/track/${track.id}/atom.xml` : '/governance/atom.xml',
        pagePath: track ? `/governance?track=${track.id}` : '/governance',
        title: label ? `Governance · ${label} · Numen Explorer` : 'Governance · Numen Explorer',
        subtitle: label ? `Referenda lifecycle events in ${label} on ${chain.chain}` : `Referenda lifecycle events on ${chain.chain}`,
        entries,
        chain,
        head,
    })
}

function voteDetail(v: VoteShape, chain: Pick<ChainProps, 'decimals' | 'symbol'>, delegatedVotes?: string): {sideLabel: string; detail: string} {
    const decision = decisionOf(v)
    const delegated = delegatedVotes && BigInt(delegatedVotes) > 0n ? `+ ${fmtApprox(delegatedVotes, chain.decimals)} delegated` : null
    if (v.kind === 'Standard') {
        const sideLabel = decision === 'aye' ? 'Aye' : 'Nay'
        const detail = joinParts(
            convictionLabel(v.conviction),
            v.balance != null ? fmtBalance(v.balance, chain.decimals, chain.symbol) : null,
            delegated
        )
        return {sideLabel, detail}
    }
    const parts = [
        v.ayeAmount && BigInt(v.ayeAmount) > 0n ? `Aye ${fmtBalance(v.ayeAmount, chain.decimals, chain.symbol)}` : null,
        v.nayAmount && BigInt(v.nayAmount) > 0n ? `Nay ${fmtBalance(v.nayAmount, chain.decimals, chain.symbol)}` : null,
        v.abstainAmount && BigInt(v.abstainAmount) > 0n ? `Abstain ${fmtBalance(v.abstainAmount, chain.decimals, chain.symbol)}` : null,
    ]
    return {
        sideLabel: v.kind === 'SplitAbstain' ? 'Split Abstain' : 'Split',
        detail: joinParts(...parts, delegated),
    }
}

function metadataActionCandidate(index: number, m: FeedMetadataActionRow): Candidate {
    const base = siteUrl()
    const set = m.method === 'MetadataSet'
    const cleanTitle = m.title?.trim() ? truncateText(m.title, TITLE_MAX) : null
    const title = set ? (cleanTitle ? `Text updated: ${cleanTitle}` : 'Text updated') : 'Text cleared'
    const snippet = set && m.description ? truncateText(stripMarkdown(m.description), SUMMARY_DESC_MAX) : null
    const summary = joinParts(`Block #${fmtInt(m.block)}`, `Preimage ${shortHash(m.hash)}`, snippet)
    const date = new Date(m.timestamp)
    return {
        sortMs: date.getTime(),
        sortBlock: m.block,
        sortKey: `${m.id}:meta`,
        entry: {
            id: `${base}/referendum/${index}#text-${m.id}`,
            title: xmlText(title),
            updated: date,
            published: date,
            links: [{href: `${base}/referendum/${index}?tab=text`, rel: 'alternate', type: 'text/html'}],
            categories: [{term: `Referenda.${m.method}`, label: set ? 'Text updated' : 'Text cleared'}],
            summary: xmlText(summary),
        },
    }
}

function votingActionCandidate(index: number, a: FeedVotingActionRow, chain: ChainProps): Candidate {
    const base = siteUrl()
    const voter = actorName(a.voter, chain) ?? shortAddr(ss58Encode(a.voter.id, chain.ss58))
    const delegator = a.delegator ? (actorName(a.delegator, chain) ?? shortAddr(ss58Encode(a.delegator.id, chain.ss58))) : null
    const {sideLabel, detail} = voteDetail(a, chain, a.delegator == null ? a.delegatedVotes : undefined)
    let title: string
    let summary: string
    if (a.delegator == null) {
        title = a.method === 'Voted' ? `${voter} voted ${sideLabel}` : `${voter} removed vote`
        summary = joinParts(detail, `Block #${fmtInt(a.block)}`)
    } else if (a.method === 'Delegated') {
        title = `${delegator} delegated to ${voter}`
        summary = joinParts(
            `Carried as ${sideLabel}`,
            convictionLabel(a.conviction),
            a.balance != null ? fmtBalance(a.balance, chain.decimals, chain.symbol) : null,
            `Block #${fmtInt(a.block)}`
        )
    } else {
        title = `${delegator} undelegated from ${voter}`
        summary = joinParts(
            a.balance != null ? fmtBalance(a.balance, chain.decimals, chain.symbol) : null,
            `Block #${fmtInt(a.block)}`
        )
    }
    const date = new Date(a.timestamp)
    return {
        sortMs: date.getTime(),
        sortBlock: a.block,
        sortKey: `${String(a.block).padStart(10, '0')}-${String(a.indexInBlock).padStart(6, '0')}:${a.id}`,
        entry: {
            id: `${base}/referendum/${index}#vote-${a.id}`,
            title: xmlText(title),
            updated: date,
            published: date,
            links: [{href: `${base}/referendum/${index}?tab=curves`, rel: 'alternate', type: 'text/html'}],
            authors: actorAuthor(a.delegator ?? a.voter, chain),
            categories: [{term: `ConvictionVoting.${a.method}`, label: a.method}],
            summary: xmlText(summary),
        },
    }
}

export function buildReferendumFeed(data: ReferendumFeedData, chain: ChainProps, head: DbHead): string | null {
    const r = data.referendum
    if (!r) return null
    const entries: Candidate[] = [
        ...rawSteps(r.timeline).map(step => refStepCandidate(r, step, chain, 'step-')),
        ...data.metadataActions.map(m => metadataActionCandidate(r.index, m)),
        ...data.votingActions.map(a => votingActionCandidate(r.index, a, chain)),
    ]
    const name = referendumTitlePart(r)
    const title = name ? `Referendum #${r.index}: ${name} · Numen Explorer` : `Referendum #${r.index} · Numen Explorer`
    return renderAtom({
        selfPath: `/referendum/${r.index}/atom.xml`,
        pagePath: `/referendum/${r.index}`,
        title,
        subtitle: `${trackLabel(r.track.name)} · Timeline, text updates, and votes on ${chain.chain}`,
        entries,
        chain,
        head,
    })
}

const TREASURY_EVENT_VERB: Record<string, string> = {
    SpendApproved: 'approved',
    AssetSpendApproved: 'approved',
    Awarded: 'awarded',
    Paid: 'paid',
    PaymentFailed: 'payment failed',
    SpendProcessed: 'processed',
    AssetSpendVoided: 'voided',
}

const BOUNTY_STEP_VERB: Record<string, string> = {
    'Bounties.BountyProposed': 'proposed',
    'Bounties.BountyApproved': 'approved',
    'Bounties.BountyBecameActive': 'funded',
    'Bounties.CuratorProposed': 'curator proposed',
    'Bounties.CuratorAccepted': 'curator accepted',
    'Bounties.CuratorUnassigned': 'curator unassigned',
    'Bounties.BountyAwarded': 'awarded',
    'Bounties.BountyClaimed': 'claimed',
    'Bounties.BountyRejected': 'rejected',
    'Bounties.BountyCanceled': 'cancelled',
    'Bounties.BountyExtended': 'extended',
}

const CHILD_BOUNTY_VERB: Record<string, string> = {
    Added: 'added',
    Awarded: 'awarded',
    Claimed: 'claimed',
    Canceled: 'cancelled',
}

function treasuryEventCandidate(ev: FeedTreasuryEventRow, data: TreasuryFeedData, chain: ChainProps): Candidate | null {
    if (!ev.block.timestamp) return null
    const base = siteUrl()
    const isLocal = ev.method === 'SpendApproved' || ev.method === 'Awarded'
    const num = isLocal ? ev.args?.proposalIndex : ev.args?.index
    const spendId = num != null ? `${isLocal ? 'local' : 'spend'}-${num}` : null
    const spend = spendId ? data.spendsById[spendId] : undefined
    const verb = TREASURY_EVENT_VERB[ev.method] ?? camelLabel(ev.method).toLowerCase()
    const amountRaw = spend?.amount ?? (ev.args?.amount != null ? String(ev.args.amount) : null)
    const amount = amountRaw != null ? fmtBalance(amountRaw, chain.decimals, chain.symbol) : null
    const beneficiary = actorName(spend?.beneficiary, chain)
    const refPart = spend?.referendum
        ? spend.referendum.title
            ? `Referendum #${spend.referendum.index} · ${truncateText(spend.referendum.title, TITLE_MAX)}`
            : `Referendum #${spend.referendum.index}`
        : null
    const title = joinParts(
        `Treasury spend${num != null ? ` #${num}` : ''} ${verb}`,
        amount ? (beneficiary ? `${amount} to ${beneficiary}` : amount) : null
    )
    const summary = joinParts(
        refPart,
        spend?.kind === 'spend_local' ? 'Local spend' : null,
        `Block #${fmtInt(ev.block.height)}`
    )
    const date = new Date(ev.block.timestamp)
    return {
        sortMs: date.getTime(),
        sortBlock: ev.block.height,
        sortKey: `${ev.id}:treasury`,
        entry: {
            id: `${base}/event/${ev.block.height}-${ev.indexInBlock}`,
            title: xmlText(title),
            updated: date,
            published: date,
            links: [{href: `${base}/governance?tab=treasury`, rel: 'alternate', type: 'text/html'}],
            authors: actorAuthor(ev.call?.origin ?? spend?.beneficiary, chain),
            categories: [{term: `Treasury.${ev.method}`, label: `Spend ${verb}`}],
            summary: xmlText(summary),
        },
    }
}

function treasuryRemovalCandidate(c: FeedTreasuryRemovalRow, data: TreasuryFeedData, chain: ChainProps): Candidate | null {
    if (!c.block.timestamp) return null
    const base = siteUrl()
    const num = c.args?.proposalId
    const spend = num != null ? data.spendsById[`local-${num}`] : undefined
    const amount = spend ? fmtBalance(spend.amount, chain.decimals, chain.symbol) : null
    const title = joinParts(`Treasury spend${num != null ? ` #${num}` : ''} removed`, amount)
    const summary = joinParts(
        spend?.referendum ? `Referendum #${spend.referendum.index}` : null,
        c.origin ? `By ${actorName(c.origin, chain)}` : null,
        `Block #${fmtInt(c.block.height)}`
    )
    const date = new Date(c.block.timestamp)
    return {
        sortMs: date.getTime(),
        sortBlock: c.block.height,
        sortKey: `${c.id}:treasury-remove`,
        entry: {
            id: `${base}/governance?tab=treasury#remove-${c.id}`,
            title: xmlText(title),
            updated: date,
            published: date,
            links: [{href: `${base}/governance?tab=treasury`, rel: 'alternate', type: 'text/html'}],
            authors: actorAuthor(c.origin, chain),
            categories: [{term: 'Treasury.remove_approval', label: 'Spend removed'}],
            summary: xmlText(summary),
        },
    }
}

function bountyStepCandidate(b: FeedBountyRow, step: RawStep, chain: ChainProps): Candidate {
    const base = siteUrl()
    const verb = BOUNTY_STEP_VERB[step.name] ?? camelLabel(step.name.split('.')[1] ?? step.name).toLowerCase()
    const desc = b.description?.trim() ? truncateText(b.description, TITLE_MAX) : null
    const title = desc ? `Bounty #${b.index} ${verb}: ${desc}` : `Bounty #${b.index} ${verb}`
    const amount = fmtBalance(step.name === 'Bounties.BountyClaimed' && b.payout != null ? b.payout : b.value, chain.decimals, chain.symbol)
    const actor =
        step.name === 'Bounties.BountyProposed'
            ? b.proposer
            : step.name === 'Bounties.BountyAwarded' || step.name === 'Bounties.BountyClaimed'
              ? b.beneficiary
              : b.curator
    const summary = joinParts(
        amount,
        actor ? actorName(actor, chain) : null,
        b.referendum ? `Referendum #${b.referendum.index}` : null,
        `Block #${fmtInt(step.block)}`
    )
    const date = new Date(step.timestamp)
    return {
        sortMs: date.getTime(),
        sortBlock: step.block,
        sortKey: `${step.event}:bounty:${b.index}`,
        entry: {
            id: `${base}/bounty/${b.index}#${step.event}`,
            title: xmlText(title),
            updated: date,
            published: date,
            links: [{href: `${base}/bounty/${b.index}`, rel: 'alternate', type: 'text/html'}],
            authors: actorAuthor(actor, chain),
            categories: [{term: step.name, label: `Bounty ${verb}`}],
            summary: xmlText(summary),
        },
    }
}

function childBountyEventCandidate(ev: FeedChildBountyEventRow, data: TreasuryFeedData, chain: ChainProps): Candidate | null {
    if (!ev.block.timestamp) return null
    const base = siteUrl()
    const parentIdx = ev.args?.index
    const childIdx = ev.args?.childIndex
    const id = parentIdx != null && childIdx != null ? `${parentIdx}-${childIdx}` : null
    const child = id ? data.childBountiesById[id] : undefined
    const verb = CHILD_BOUNTY_VERB[ev.method] ?? camelLabel(ev.method).toLowerCase()
    const desc = child?.description?.trim() ? truncateText(child.description, TITLE_MAX) : null
    const tag = id ? ` #${id}` : ''
    const title = desc ? `Child bounty${tag} ${verb}: ${desc}` : `Child bounty${tag} ${verb}`
    const amountRaw = ev.method === 'Claimed' ? (child?.payout ?? (ev.args?.payout != null ? String(ev.args.payout) : null)) : child?.value
    const amount = amountRaw != null && BigInt(amountRaw) > 0n ? fmtBalance(amountRaw, chain.decimals, chain.symbol) : null
    const summary = joinParts(
        amount,
        parentIdx != null ? `Parent Bounty #${parentIdx}` : null,
        child?.beneficiary ? `Beneficiary ${actorName(child.beneficiary, chain)}` : null,
        `Block #${fmtInt(ev.block.height)}`
    )
    const date = new Date(ev.block.timestamp)
    const href = parentIdx != null ? `${base}/bounty/${parentIdx}?tab=children` : `${base}/bounties`
    return {
        sortMs: date.getTime(),
        sortBlock: ev.block.height,
        sortKey: `${ev.id}:child-bounty`,
        entry: {
            id: `${base}/event/${ev.block.height}-${ev.indexInBlock}`,
            title: xmlText(title),
            updated: date,
            published: date,
            links: [{href, rel: 'alternate', type: 'text/html'}],
            authors: actorAuthor(child?.beneficiary ?? child?.curator, chain),
            categories: [{term: `ChildBounties.${ev.method}`, label: `Child bounty ${verb}`}],
            summary: xmlText(summary),
        },
    }
}

export function buildTreasuryFeed(data: TreasuryFeedData, chain: ChainProps, head: DbHead): string {
    const entries: Candidate[] = []
    for (const ev of data.treasuryEvents) {
        const c = treasuryEventCandidate(ev, data, chain)
        if (c) entries.push(c)
    }
    for (const rem of data.removals) {
        const c = treasuryRemovalCandidate(rem, data, chain)
        if (c) entries.push(c)
    }
    for (const b of data.bounties) {
        for (const step of rawSteps(b.timeline)) entries.push(bountyStepCandidate(b, step, chain))
    }
    for (const ev of data.childBountyEvents) {
        const c = childBountyEventCandidate(ev, data, chain)
        if (c) entries.push(c)
    }
    return renderAtom({
        selfPath: '/treasury/atom.xml',
        pagePath: '/governance?tab=treasury',
        title: 'Treasury & Bounties · Numen Explorer',
        subtitle: `Treasury spends, bounties, and child bounties on ${chain.chain}`,
        entries,
        chain,
        head,
    })
}

const MSIG_VERB: Record<string, string> = {
    'Multisig.NewMultisig': 'started',
    'Multisig.MultisigApproval': 'approved',
    'Multisig.MultisigExecuted': 'executed',
    'Multisig.MultisigCancelled': 'cancelled',
}

function multisigSteps(timeline: unknown): MultisigStep[] {
    if (!Array.isArray(timeline)) return []
    return (timeline as MultisigStep[]).filter(
        s => typeof s?.event === 'string' && typeof s?.name === 'string' && typeof s?.block === 'number' && typeof s?.timestamp === 'string'
    )
}

export function buildAccountFeed(hex: string, data: AccountFeedData, chain: ChainProps, head: DbHead): string {
    const base = siteUrl()
    const addr = ss58Encode(hex, chain.ss58)
    const evmLow = data.account?.evmAddress?.toLowerCase() ?? null
    const entries: Candidate[] = []

    for (const t of data.transfers) {
        const sent = t.from.id === hex
        const received = t.to.id === hex
        const amount = fmtBalance(t.amount, chain.decimals, chain.symbol)
        const title =
            sent && received
                ? `Self transfer ${amount}`
                : sent
                  ? `Sent ${amount} to ${actorName(t.to, chain)}`
                  : `Received ${amount} from ${actorName(t.from, chain)}`
        const href = t.extrinsic ? `${base}/extrinsic/${extrinsicPath(t.extrinsic.id)}` : `${base}/block/${t.block.height}`
        const date = new Date(t.timestamp)
        entries.push({
            sortMs: date.getTime(),
            sortBlock: t.block.height,
            sortKey: `${t.id}:transfer`,
            entry: {
                id: `${base}/account/${addr}#transfer-${t.id}`,
                title: xmlText(title),
                updated: date,
                published: date,
                links: [{href, rel: 'alternate', type: 'text/html'}],
                authors: actorAuthor(t.from, chain),
                categories: [{term: 'transfer', label: 'Transfer'}],
                summary: xmlText(joinParts(amount, `Block #${fmtInt(t.block.height)}`)),
            },
        })
    }

    if (evmLow) {
        for (const t of data.tokenTransfers) {
            const sent = t.from.toLowerCase() === evmLow
            const received = t.to.toLowerCase() === evmLow
            const sym = t.token.symbol?.trim() || shortHash(t.token.id)
            const amount = t.token.decimals != null ? fmtBalance(t.amount, t.token.decimals, sym) : `${fmtInt(t.amount)} ${sym}`
            const title =
                sent && received
                    ? `Self token transfer ${amount}`
                    : sent
                      ? `Sent ${amount} to ${evmName(t.to, chain, 'Burn')}`
                      : `Received ${amount} from ${evmName(t.from, chain, 'Mint')}`
            const href = t.transaction
                ? `${base}/tx/${t.transaction.id}`
                : t.extrinsic
                  ? `${base}/extrinsic/${extrinsicPath(t.extrinsic.id)}`
                  : `${base}/block/${t.block.height}`
            const date = new Date(t.timestamp)
            entries.push({
                sortMs: date.getTime(),
                sortBlock: t.block.height,
                sortKey: `${t.id}:token-transfer`,
                entry: {
                    id: `${base}/account/${addr}#token-${t.id}`,
                    title: xmlText(title),
                    updated: date,
                    published: date,
                    links: [{href, rel: 'alternate', type: 'text/html'}],
                    categories: [{term: 'token-transfer', label: 'Token transfer'}],
                    summary: xmlText(joinParts(t.token.name?.trim() || sym, `Block #${fmtInt(t.block.height)}`)),
                },
            })
        }
    }

    for (const a of data.votingActions) {
        const {sideLabel, detail} = voteDetail(a, chain, a.delegatedVotes)
        const refName = a.referendum.title?.trim() ? truncateText(a.referendum.title, TITLE_MAX) : null
        const verb = a.method === 'Voted' ? `Voted ${sideLabel}` : 'Removed vote'
        const title = refName ? `${verb} on Referendum #${a.referendum.index}: ${refName}` : `${verb} on Referendum #${a.referendum.index}`
        const date = new Date(a.timestamp)
        entries.push({
            sortMs: date.getTime(),
            sortBlock: a.block,
            sortKey: `${String(a.block).padStart(10, '0')}-${String(a.indexInBlock).padStart(6, '0')}:vote:${a.id}`,
            entry: {
                id: `${base}/account/${addr}#vote-${a.id}`,
                title: xmlText(title),
                updated: date,
                published: date,
                links: [{href: `${base}/referendum/${a.referendum.index}?tab=curves`, rel: 'alternate', type: 'text/html'}],
                categories: [{term: `ConvictionVoting.${a.method}`, label: 'Vote'}],
                summary: xmlText(joinParts(detail, `Block #${fmtInt(a.block)}`)),
            },
        })
    }

    for (const d of data.delegOut) {
        const track = trackLabel(d.track.name)
        const target = actorName(d.target, chain)
        const amount = d.balance != null ? fmtBalance(d.balance, chain.decimals, chain.symbol) : null
        const title = d.method === 'Delegated' ? `Delegated to ${target} on ${track}` : `Undelegated from ${target} on ${track}`
        const date = new Date(d.timestamp)
        entries.push({
            sortMs: date.getTime(),
            sortBlock: d.block,
            sortKey: `${String(d.block).padStart(10, '0')}-${String(d.indexInBlock).padStart(6, '0')}:deleg-out:${d.id}`,
            entry: {
                id: `${base}/account/${addr}#deleg-out-${d.id}`,
                title: xmlText(title),
                updated: date,
                published: date,
                links: [{href: `${base}/account/${addr}?tab=delegation-history`, rel: 'alternate', type: 'text/html'}],
                categories: [{term: `ConvictionVoting.${d.method}`, label: 'Delegation'}],
                summary: xmlText(joinParts(d.conviction ? convictionLabel(d.conviction) : null, amount, `Block #${fmtInt(d.block)}`)),
            },
        })
    }

    for (const d of data.delegIn) {
        const track = trackLabel(d.track.name)
        const who = actorName(d.who, chain)
        const amount = d.balance != null ? fmtBalance(d.balance, chain.decimals, chain.symbol) : null
        const title = d.method === 'Delegated' ? `Received delegation from ${who} on ${track}` : `${who} undelegated on ${track}`
        const date = new Date(d.timestamp)
        entries.push({
            sortMs: date.getTime(),
            sortBlock: d.block,
            sortKey: `${String(d.block).padStart(10, '0')}-${String(d.indexInBlock).padStart(6, '0')}:deleg-in:${d.id}`,
            entry: {
                id: `${base}/account/${addr}#deleg-in-${d.id}`,
                title: xmlText(title),
                updated: date,
                published: date,
                links: [{href: `${base}/account/${addr}?tab=delegator-history`, rel: 'alternate', type: 'text/html'}],
                authors: actorAuthor(d.who, chain),
                categories: [{term: `ConvictionVoting.${d.method}`, label: 'Delegation'}],
                summary: xmlText(joinParts(d.conviction ? convictionLabel(d.conviction) : null, amount, `Block #${fmtInt(d.block)}`)),
            },
        })
    }

    for (const r of data.referendums) {
        const refName = referendumTitlePart(r)
        const title = refName ? `Submitted Referendum #${r.index}: ${refName}` : `Submitted Referendum #${r.index}`
        const date = new Date(r.submittedTimestamp)
        entries.push({
            sortMs: date.getTime(),
            sortBlock: r.submittedAt,
            sortKey: `${String(r.submittedAt).padStart(10, '0')}:ref:${r.index}`,
            entry: {
                id: `${base}/account/${addr}#referendum-${r.index}`,
                title: xmlText(title),
                updated: date,
                published: date,
                links: [{href: `${base}/referendum/${r.index}`, rel: 'alternate', type: 'text/html'}],
                categories: [{term: 'Referenda.Submitted', label: 'Referendum'}],
                summary: xmlText(
                    joinParts(
                        trackLabel(r.track.name),
                        r.proposalAmount ? fmtBalance(r.proposalAmount, chain.decimals, chain.symbol) : null,
                        `Block #${fmtInt(r.submittedAt)}`
                    )
                ),
            },
        })
    }

    for (const p of data.treasuryPayouts) {
        const iso = data.payoutBlockTimes[p.block]
        if (!iso) continue
        const amount = fmtBalance(p.amount, chain.decimals, chain.symbol)
        const kind =
            p.role === 'Curator'
                ? 'curator fee'
                : p.source === 'Spend'
                  ? `treasury spend${p.spend ? ` #${p.spend.id.split('-')[1]}` : ''}`
                  : p.source === 'Bounty'
                    ? `bounty${p.bounty ? ` #${p.bounty.index}` : ''}`
                    : `child bounty${p.childBounty ? ` #${p.childBounty.parent.index}-${p.childBounty.childIndex}` : ''}`
        const href =
            p.bounty != null
                ? `${base}/bounty/${p.bounty.index}`
                : p.childBounty != null
                  ? `${base}/bounty/${p.childBounty.parent.index}?tab=children`
                  : `${base}/account/${addr}?tab=treasury`
        const date = new Date(iso)
        entries.push({
            sortMs: date.getTime(),
            sortBlock: p.block,
            sortKey: `${p.id}:payout`,
            entry: {
                id: `${base}/account/${addr}#payout-${p.id}`,
                title: xmlText(`Received ${kind}: ${amount}`),
                updated: date,
                published: date,
                links: [{href, rel: 'alternate', type: 'text/html'}],
                categories: [{term: `treasury-${p.source.toLowerCase()}`, label: 'Treasury'}],
                summary: xmlText(joinParts(p.bounty?.description ?? p.childBounty?.description, `Block #${fmtInt(p.block)}`)),
            },
        })
    }

    for (const op of data.multisigOps) {
        const msigLabel = actorName(op.multisig, chain)
        for (const step of multisigSteps(op.timeline)) {
            const verb = MSIG_VERB[step.name] ?? camelLabel(step.name.split('.')[1] ?? step.name).toLowerCase()
            const href = step.extrinsic ? `${base}/extrinsic/${extrinsicPath(step.extrinsic)}` : `${base}/account/${addr}?tab=multisig`
            const date = new Date(step.timestamp)
            entries.push({
                sortMs: date.getTime(),
                sortBlock: step.block,
                sortKey: `${step.event}:msig`,
                entry: {
                    id: `${base}/account/${addr}#msig-${step.event}`,
                    title: xmlText(`Multisig operation ${verb} (${shortHash(op.callHash)})`),
                    updated: date,
                    published: date,
                    links: [{href, rel: 'alternate', type: 'text/html'}],
                    categories: [{term: step.name, label: 'Multisig'}],
                    summary: xmlText(joinParts(op.multisig.id !== hex ? `Multisig ${msigLabel}` : null, `Threshold ${op.threshold}`, `Block #${fmtInt(step.block)}`)),
                },
            })
        }
    }

    const name =
        identityLabel(data.account ?? undefined) ??
        wellKnownAccount(hex, chain.evmChainId)?.label ??
        (hex === chain.treasuryAccount ? CONFIG.wellKnown.treasury.label : undefined)
    const short = shortAddr(addr)
    const title = name ? `${truncateText(name, TITLE_MAX - 14)} (${short}) · Numen Explorer` : `Account ${short} · Numen Explorer`
    return renderAtom({
        selfPath: `/account/${addr}/atom.xml`,
        pagePath: `/account/${addr}`,
        title,
        subtitle: `Activity for ${addr} on ${chain.chain}`,
        entries,
        chain,
        head,
    })
}
