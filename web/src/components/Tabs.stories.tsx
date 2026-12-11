import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {all, expectArrowsOnLabelLine, linksByKeyboard, linkStrip, tabCount} from '../../.storybook/fit'
import {TabNav, TabStrips, panelTabs, type Panel, type TabItem} from './Tabs'

const meta = {title: 'Components/Tabs'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>
type Play = NonNullable<Story['play']>

const items = (labels: string[], active: number, counts?: number[]): TabItem[] =>
    labels.map((label, i) => ({label, href: `?tab=${label.toLowerCase()}`, active: i === active, count: counts?.[i]}))

const ACCOUNT_TABS = ['Extrinsics', 'Transfers', 'Tokens', 'Identity', 'Judgements', 'Subs', 'Votes', 'Delegations', 'Proxies', 'Multisig', 'Locks', 'Vesting', 'Mining', 'Validator']

const TOKEN_TABS = items(['Holders', 'Transfers', 'Contract'], 1, [0, 1, 1_234_567])

const VERIFIED_CONTRACT_TABS: TabItem[] = [
    {label: 'Transactions', count: 12, href: '?tab=txs', active: false},
    {label: 'Contract', verified: true, href: '?tab=contract', active: true},
    {label: 'Events', count: 3, href: '?tab=events', active: false},
]

function Section({title, testId, children}: {title: string; testId?: string; children: ReactNode}) {
    return (
        <div data-testid={testId} className="space-y-1.5">
            <div className="text-xs text-muted-foreground">{title}</div>
            {children}
        </div>
    )
}

// the open page's link is scrolled into the strip, clear of the arrows, which
// sit on the label line
const currentInView: Play = async ({canvas, canvasElement}) => {
    await canvas.findByRole('button', {name: 'Scroll left'})
    const link = canvas.getByRole('link', {current: 'page'}).getBoundingClientRect()
    const strip = canvasElement.querySelector('.overflow-x-auto')!.getBoundingClientRect()
    const arrows = canvas.getAllByRole('button').map(b => b.getBoundingClientRect())
    await expect(link.left >= strip.left && link.right <= strip.right && arrows.every(a => link.right <= a.left || link.left >= a.right)).toBe(true)
    expectArrowsOnLabelLine(canvasElement)
}

const panel = (label: string, count?: number, group?: string, verified?: boolean): Panel => ({
    slug: label.toLowerCase(),
    label,
    group,
    count,
    verified,
    body: () => <Card className="px-5 py-6 text-sm text-muted-foreground">{label} panel</Card>,
})

export const LineVariants: Story = {
    render: () => (
        <div className="space-y-6">
            <Section title="Single tab" testId="single">
                <TabNav aria-label="Single tab" items={items(['Transfers'], 0, [42])} />
            </Section>
            <Section title="With counts" testId="with-counts">
                <TabNav aria-label="With counts" items={TOKEN_TABS} />
            </Section>
            <Section title="Without counts" testId="without-counts">
                <TabNav aria-label="Without counts" items={items(['Referenda', 'Treasury spends', 'Bounties', 'Tracks'], 0)} />
            </Section>
            <Section title="With verified icon" testId="with-verified">
                <TabNav aria-label="With verified" items={VERIFIED_CONTRACT_TABS} />
            </Section>
            <Section title="None active" testId="none-active">
                <TabNav aria-label="None active" items={items(['Holders', 'Transfers', 'Contract'], -1)} />
            </Section>
        </div>
    ),
    play: all(
        linkStrip('Single tab', 'Transfers'),
        linkStrip('With counts', 'Transfers'),
        linkStrip('Without counts', 'Referenda'),
        linkStrip('With verified', 'Contract'),
        linkStrip('None active'),
        async ({canvas}) => {
            expect(tabCount(canvas.getByTestId('single'), 'transfers')).toBe('42')
            expect(['holders', 'transfers', 'contract'].map(slug => tabCount(canvas.getByTestId('with-counts'), slug))).toEqual(['0', '1', '1,234,567'])
            expect(canvas.getByTestId('without-counts').querySelector('[data-slot=badge]')).toBeNull()

            const verifiedNav = within(canvas.getByRole('navigation', {name: 'With verified'}))
            expect(verifiedNav.getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeVisible()
            expect(verifiedNav.getByRole('link', {name: /^Transactions/}).querySelector('[data-slot=verified]')).toBeNull()
            expect(verifiedNav.getByRole('link', {name: /^Events/}).querySelector('[data-slot=verified]')).toBeNull()
        }
    ),
}

export const HeadingVariant: Story = {
    render: () => (
        <div className="space-y-6">
            <Section title="With counts">
                <TabNav
                    variant="heading"
                    aria-label="Activity"
                    items={[
                        {label: 'Transfers', count: 114_665, href: '?activity=transfers', active: true},
                        {label: 'EVM txs', count: 0, href: '?activity=evm', active: false},
                    ]}
                />
            </Section>
            <Section title="Without counts">
                <TabNav
                    variant="heading"
                    aria-label="Governance"
                    items={[
                        {label: 'Referenda', href: '?gov=referenda', active: true},
                        {label: 'Spends', href: '?gov=spends', active: false},
                    ]}
                />
            </Section>
        </div>
    ),
    play: all(
        linkStrip('Activity', 'Transfers'),
        linkStrip('Governance', 'Referenda'),
        async ({canvas, canvasElement}) => {
            expect(canvasElement.querySelector('[data-slot=badge]')).toBeNull()
            expect(canvasElement.querySelector('.overflow-x-auto')).toBeNull()
            expect(canvas.queryAllByRole('button')).toHaveLength(0)

            const activityLinks = within(canvas.getByRole('navigation', {name: 'Activity'})).getAllByRole('link')
            expect(activityLinks.map(a => a.querySelector('span')?.textContent ?? null)).toEqual(['114,665', '0'])
            expect(activityLinks.map(a => a.getAttribute('data-active'))).toEqual(['true', 'false'])

            const govLinks = within(canvas.getByRole('navigation', {name: 'Governance'})).getAllByRole('link')
            expect(govLinks.map(a => a.querySelector('span')?.textContent ?? null)).toEqual([null, null])
        }
    ),
}

export const LineKeyboard: Story = {render: () => <TabNav aria-label="Token" items={TOKEN_TABS} />, play: linksByKeyboard}

// a strip as narrow as a phone's
export const LineOverflowing: Story = {
    render: () => (
        <div className="max-w-80">
            <TabNav aria-label="Account" items={items(ACCOUNT_TABS, 12, ACCOUNT_TABS.map((_, i) => i * 37))} />
        </div>
    ),
    play: all(linkStrip('Account', 'Mining'), currentInView),
}

const PANELS = [panel('Events', 7), panel('Calls', 3), panel('Logs')]

// a page's own strip over its open panel, laid out the way the pages do it
const PanelsPage = ({navLabel, at}: {navLabel: string; at: string | undefined}) => {
    const tabs = panelTabs(PANELS, at, s => `?tab=${s}`)
    return (
        <>
            <TabNav aria-label={navLabel} items={tabs.items} />
            <div className="mt-4">{tabs.active.body()}</div>
        </>
    )
}

export const PanelSelection: Story = {
    render: () => (
        <div className="space-y-6">
            <Section title="Known slug" testId="known">
                <PanelsPage navLabel="Known slug" at="calls" />
            </Section>
            <Section title="Unknown slug falls back to first" testId="unknown">
                <PanelsPage navLabel="Unknown slug" at="nope" />
            </Section>
            <Section title="Missing slug falls back to first" testId="missing">
                <PanelsPage navLabel="Missing slug" at={undefined} />
            </Section>
        </div>
    ),
    play: all(
        linkStrip('Known slug', 'Calls'),
        linkStrip('Unknown slug', 'Events'),
        linkStrip('Missing slug', 'Events'),
        async ({canvas}) => {
            await expect(within(canvas.getByTestId('known')).getByText('Calls panel')).toBeVisible()
            await expect(within(canvas.getByTestId('unknown')).getByText('Events panel')).toBeVisible()
            await expect(within(canvas.getByTestId('missing')).getByText('Events panel')).toBeVisible()
        }
    ),
}

const GROUPED = [panel('Extrinsics', 9), panel('Native', 12, 'Transfers'), panel('Tokens', 1, 'Transfers'), panel('Direct', undefined, 'Identity'), panel('Logs', 3)]
const MIXED_VERIFIED = [panel('Extrinsics', 9), panel('Code', undefined, 'Contract', true), panel('Events', 4, 'Contract'), panel('Approvals', 2, 'Contract')]

const GroupedPage = ({panels = GROUPED, navLabel, at, head}: {panels?: Panel[]; navLabel: string; at: string; head?: string}) => {
    const tabs = panelTabs(panels, at, s => `?tab=${s}`)
    return (
        <>
            <TabStrips aria-label={navLabel} tabs={tabs}>
                {head && <div className="mt-4 text-sm text-muted-foreground">{head}</div>}
            </TabStrips>
            <div className="mt-4">{tabs.active.body()}</div>
        </>
    )
}

export const GroupedStrips: Story = {
    render: () => (
        <div className="space-y-8">
            <Section title="Multi-member group with head slot" testId="multi">
                <GroupedPage navLabel="Multi-member" at="tokens" head="Group summary" />
            </Section>
            <Section title="Single-member group still draws secondary strip" testId="single">
                <GroupedPage navLabel="Single-member" panels={[panel('Extrinsics', 4), panel('Tokens', 2, 'Assets'), panel('Events', 9)]} at="tokens" />
            </Section>
            <Section title="Mixed counted and verified group" testId="mixed">
                <GroupedPage navLabel="Mixed group" panels={MIXED_VERIFIED} at="code" />
            </Section>
            <Section title="Ungrouped active panel omits secondary strip" testId="ungrouped">
                <GroupedPage navLabel="Ungrouped active" at="extrinsics" />
            </Section>
        </div>
    ),
    play: all(
        linkStrip('Multi-member', 'Transfers'),
        linkStrip('Transfers', 'Tokens'),
        linkStrip('Single-member', 'Assets'),
        linkStrip('Assets', 'Tokens'),
        linkStrip('Mixed group', 'Contract'),
        linkStrip('Contract', 'Code'),
        linkStrip('Ungrouped active', 'Extrinsics'),
        async ({canvas}) => {
            const multi = canvas.getByTestId('multi')
            expect(['extrinsics', 'native', 'logs'].map(slug => tabCount(multi, slug))).toEqual(['9', '13', '3'])
            expect(multi.querySelector('nav a[href$="?tab=direct"] [data-slot=badge]')).toBeNull()
            const transfersSub = canvas.getByRole('navigation', {name: 'Transfers'})
            expect(['native', 'tokens'].map(slug => tabCount(transfersSub, slug))).toEqual(['12', '1'])
            await expect(within(multi).getByText('Group summary')).toBeVisible()
            await expect(within(multi).getByText('Tokens panel')).toBeVisible()

            const assetsSub = canvas.getByRole('navigation', {name: 'Assets'})
            expect(within(assetsSub).getAllByRole('link')).toHaveLength(1)
            expect(tabCount(assetsSub, 'tokens')).toBe('2')

            const mixedPrimary = canvas.getByRole('navigation', {name: 'Mixed group'})
            const mixedContract = within(mixedPrimary).getByRole('link', {name: /^Contract/})
            expect(tabCount(mixedPrimary, 'code')).toBe('6')
            expect(tabCount(mixedPrimary, 'extrinsics')).toBe('9')
            expect(mixedContract.querySelector('[data-slot=verified]')).toBeVisible()
            expect(within(mixedPrimary).getByRole('link', {name: /^Extrinsics/}).querySelector('[data-slot=verified]')).toBeNull()

            const contractSub = canvas.getByRole('navigation', {name: 'Contract'})
            const codeTab = within(contractSub).getByRole('link', {name: 'Code'})
            expect(codeTab.querySelector('[data-slot=verified]')).toBeVisible()
            expect(codeTab.querySelector('[data-slot=badge]')).toBeNull()
            expect(['events', 'approvals'].map(slug => tabCount(contractSub, slug))).toEqual(['4', '2'])
            expect(within(contractSub).getByRole('link', {name: /^Events/}).querySelector('[data-slot=verified]')).toBeNull()
            expect(within(contractSub).getByRole('link', {name: /^Approvals/}).querySelector('[data-slot=verified]')).toBeNull()

            const ungrouped = canvas.getByTestId('ungrouped')
            expect(within(ungrouped).getAllByRole('navigation')).toHaveLength(1)
            await expect(within(ungrouped).getByText('Extrinsics panel')).toBeVisible()
        }
    ),
}
