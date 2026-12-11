import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {fmtSpan} from '@/lib/format'
import type {ProxyRow} from '@/lib/gql'
import {proxyScopes} from '@/lib/proxyTypes'
import {CHAIN, proxyDelegates, proxyFor} from '../../../../mock/fixtures/accounts.js'
import {columnTexts} from '../../../.storybook/fit'
import {ProxiesTable} from './ProxiesTable'

const meta = {title: 'Pages/Account/Proxies'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const table = (label: string, rows: ProxyRow[], revive = false) => (
    <Card size="flush">
        <ProxiesTable label={label} rows={rows} chain={CHAIN} scopes={proxyScopes(revive)} />
    </Card>
)

// a page past the last leaves the Proxy for list empty, Delegates to only shows with rows
export const InEmpty: Story = {
    render: () => table('Proxy for', []),
    play: ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

export const InOne: Story = {
    render: () => table('Proxy for', proxyFor(1)),
    play: ({canvasElement}) => {
        expect(within(canvasElement).getByRole('columnheader', {name: 'Proxy for'})).toBeInTheDocument()
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(1)
    },
}

const delays = (root: HTMLElement) => [...root.querySelectorAll('tbody tr')].map(tr => tr.lastElementChild!.textContent)
const after = (blocks: number) => fmtSpan(blocks * CHAIN.blockTime)

const ALL_DELAYS: ProxyRow[] = [
    ...(proxyDelegates(9) as ProxyRow[]),
    {...(proxyDelegates(1)[0] as ProxyRow), id: 'proxy-one-block', proxyType: 'Governance', delay: 1},
]

// three types against zero, singular 1-block, medium and day delays, plus badge tones
export const EveryTypeAndDelay: Story = {
    render: () => table('Delegates to', ALL_DELAYS),
    play: ({canvasElement}) => {
        const expectedTypes = [...Array.from({length: 9}, (_, i) => ['Any', 'Governance', 'NonTransfer'][i % 3]), 'Governance']
        expect(columnTexts(canvasElement, 'Type')).toEqual(expectedTypes)
        const rows = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')]
        expect(rows.map(r => r.cells[1].querySelector('[data-variant]')!.getAttribute('data-variant'))).toEqual(expectedTypes.map(t => (t === 'Any' ? 'warn' : 'idle')))
        expect(delays(canvasElement)).toEqual([
            ...Array(3).fill('—'),
            ...Array(3).fill(`100 blocks ≈ ${after(100)}`),
            ...Array(3).fill(`14,400 blocks ≈ ${after(14_400)}`),
            `1 block ≈ ${after(1)}`,
        ])
    },
}

const FRONTIER_SCOPES: ProxyRow[] = ['Any', 'NonTransfer', 'Governance', 'Staking'].map((proxyType, i) => ({
    ...(proxyDelegates(4)[i] as ProxyRow),
    proxyType,
}))

const REVIVE_SCOPE: ProxyRow[] = [{...(proxyDelegates(1)[0] as ProxyRow), id: 'proxy-revive', proxyType: 'NonTransfer'}]

// every proxy type hover scope under Frontier and Revive, plus an unknown runtime type with no tooltip
export const TypeScopes: Story = {
    render: () => (
        <div className="space-y-6">
            <section data-case="frontier" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Frontier runtime scopes and unknown type</div>
                {table('Delegates to', FRONTIER_SCOPES, false)}
            </section>
            <section data-case="revive" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Revive runtime NonTransfer scope</div>
                {table('Delegates to', REVIVE_SCOPE, true)}
            </section>
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        const frontier = canvasElement.querySelector<HTMLElement>('[data-case="frontier"]')!
        const revive = canvasElement.querySelector<HTMLElement>('[data-case="revive"]')!

        const checkHover = async (root: HTMLElement, proxyType: string, lines: string[]) => {
            const trigger = within(root).getByText(proxyType)
            await userEvent.hover(trigger)
            const tip = await screen.findByRole('tooltip')
            await expect([...tip.querySelectorAll('span > span')].map(s => s.textContent)).toEqual(lines)
            await userEvent.unhover(trigger)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        }

        await checkHover(frontier, 'Any', ['Can call anything, transfers included'])
        await checkHover(frontier, 'NonTransfer', ['Can call anything except', 'Balances', 'EVM', 'Ethereum', 'Vesting.vested_transfer'])
        await checkHover(frontier, 'Governance', ['Can only call', 'Treasury', 'Bounties', 'ChildBounties', 'ConvictionVoting', 'Referenda', 'Utility'])
        await checkHover(revive, 'NonTransfer', ['Can call anything except', 'Balances', 'Revive', 'Vesting.vested_transfer'])

        await userEvent.hover(within(frontier).getByText('Staking'))
        await new Promise(r => setTimeout(r, 800))
        await expect(screen.queryByRole('tooltip')).toBeNull()
    },
}
