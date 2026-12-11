import {notFound} from 'next/navigation'
import AccountLink from '@/components/AccountLink'
import FeedButton from '@/components/FeedButton'
import Pager from '@/components/Pager'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import {DetailCard, DetailRow, NONE} from '@/components/Detail'
import {BlockLink} from '@/components/links'
import {bountyStatusTone} from '@/components/bounties'
import {CROSS, RING, StepLinks, TICK, TimelineItem, TimelineList, rawSteps} from '@/components/timeline'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {chainProps} from '@/lib/chain'
import {camelLabel, fmtBalance} from '@/lib/format'
import {bountyDetail, bountyMeta, eventsByIds, type AccountRef} from '@/lib/gql'
import {formatBountyMeta, pageMeta} from '@/lib/metadata'
import {paging} from '@/lib/paging'
import {parseInt32} from '@/lib/route'
import {ss58Encode} from '@/lib/ss58'
import {ChildBountiesTable} from './table'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

// the rail marks how a bounty ended, everything before that is a step along
const STEP_TONE = (name: string): 'pos' | 'neg' | 'primary' | 'idle' =>
    name === 'Bounties.BountyClaimed' ? 'pos' : /Rejected|Canceled|Unassigned/.test(name) ? 'neg' : name === 'Bounties.BountyAwarded' ? 'primary' : 'idle'

const STEP_ICON = (name: string) => (name === 'Bounties.BountyClaimed' ? TICK : /Rejected|Canceled|Unassigned/.test(name) ? CROSS : RING)

// the event names read as what happened to the bounty
const STEP_LABEL: Record<string, string> = {
    'Bounties.BountyProposed': 'Proposed',
    'Bounties.BountyApproved': 'Approved',
    'Bounties.BountyBecameActive': 'Funded',
    'Bounties.CuratorProposed': 'Curator proposed',
    'Bounties.CuratorAccepted': 'Curator accepted',
    'Bounties.CuratorUnassigned': 'Curator unassigned',
    'Bounties.BountyAwarded': 'Awarded',
    'Bounties.BountyClaimed': 'Claimed',
    'Bounties.BountyRejected': 'Rejected',
    'Bounties.BountyCanceled': 'Cancelled',
    'Bounties.BountyExtended': 'Extended',
}

export async function generateMetadata(props: PageProps<'/bounty/[id]'>) {
    const {id} = await props.params
    const fallback = `Bounty #${id}`
    const index = parseInt32(id)
    if (index === null) return pageMeta(fallback)
    try {
        const [chain, {bounties}] = await Promise.all([chainProps(), bountyMeta(index)])
        if (bounties[0]) return formatBountyMeta(bounties[0], chain)
    } catch {}
    return pageMeta(fallback)
}

async function BountyPage(props: PageProps<'/bounty/[id]'>) {
    const {id} = await props.params
    const sp = await props.searchParams
    const tab = String(sp.tab ?? '')
    const index = parseInt32(id)
    if (index === null) notFound()
    const pg = paging(sp)
    const [chain, data] = await Promise.all([chainProps(), bountyDetail(index, {limit: pg.size, offset: pg.offset})])
    const b = data.bounties[0]
    if (!b) notFound()

    const trail = rawSteps(b.timeline)
    const stepOf = new Map(trail.map(s => [s.event, s]))
    const {events} = await eventsByIds(trail.map(s => s.event))

    const acc =(a: AccountRef | null) => (a ? <AccountLink addr={ss58Encode(a.id, chain.ss58)} acc={a} /> : NONE)

    const children = (
        <>
            <Card size="flush">
                <ChildBountiesTable rows={data.childBounties} chain={chain} />
            </Card>
            <Pager paging={pg} total={data.childCount.totalCount} href={`/bounty/${b.index}?tab=children`} />
        </>
    )

    const overview = (
        <DetailCard>
            <DetailRow label="Value">{fmtBalance(b.value, chain.decimals, chain.symbol)}</DetailRow>
            {b.fee != null && <DetailRow label="Curator fee">{fmtBalance(b.fee, chain.decimals, chain.symbol)}</DetailRow>}
            {b.payout != null && <DetailRow label="Payout">{fmtBalance(b.payout, chain.decimals, chain.symbol)}</DetailRow>}
            <DetailRow label="Proposer">{acc(b.proposer)}</DetailRow>
            {b.curator && <DetailRow label="Curator">{acc(b.curator)}</DetailRow>}
            {b.beneficiary && <DetailRow label="Beneficiary">{acc(b.beneficiary)}</DetailRow>}
            {b.updateDue != null && (
                <DetailRow label="Curator update due">
                    <BlockLink height={b.updateDue} />
                </DetailRow>
            )}
            {b.unlockAt != null && (
                <DetailRow label="Payout unlocks at">
                    <BlockLink height={b.unlockAt} />
                </DetailRow>
            )}
            <DetailRow label="Proposed at">
                <BlockLink height={b.createdAt} />
            </DetailRow>
        </DetailCard>
    )

    const timeline = (
        <TimelineList empty={events.length === 0}>
            {events.map(e => {
                const s = stepOf.get(e.id)!
                return (
                    <TimelineItem
                        key={e.id}
                        tone={STEP_TONE(s.name)}
                        icon={STEP_ICON(s.name)}
                        title={STEP_LABEL[s.name] ?? camelLabel(s.name.split('.')[1])}
                        iso={s.timestamp}
                        links={<StepLinks block={s.block} event={e} />}
                    />
                )
            })}
        </TimelineList>
    )

    const tabs = panelTabs([
        {slug: 'timeline', label: 'Timeline', count: trail.length, body: () => timeline},
        ...(data.childCount.totalCount > 0 ? ([{slug: 'children', label: 'Child bounties', count: data.childCount.totalCount, body: () => children}] as Panel[]) : []),
    ], tab, s => `/bounty/${b.index}?tab=${s}`)

    return (
        <div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
                <h1 className="text-lg font-semibold">Bounty #{b.index}</h1>
                <Badge variant={bountyStatusTone(b.status)}>{camelLabel(b.status)}</Badge>
                <FeedButton
                    className="ml-auto"
                    feeds={[{href: '/treasury/atom.xml', title: 'Treasury & Bounties', description: 'Treasury spends, bounties, and child bounties'}]}
                />
            </div>
            {b.description && <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground wrap-anywhere">{b.description}</p>}

            <div className="mt-4">{overview}</div>

            <div className="mt-7">
                <TabNav aria-label="Bounty" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(BountyPage)
