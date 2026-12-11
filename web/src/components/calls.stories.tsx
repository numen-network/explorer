import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, screen, waitFor, within} from 'storybook/test'
import type {CallCount, CallRef} from '@/lib/gql'
import {expectFits} from '../../.storybook/fit'
import {CallCell, CallPill, ClassBadge, ResultBadge} from './calls'

const meta = {title: 'Components/Calls'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function Case({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-1 py-2 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-4" data-case={label}>
            <span className="text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0 wrap-anywhere">{children}</div>
        </div>
    )
}

const call = (name: string): CallRef => ({pallet: name.split('.')[0], method: name.split('.')[1]})
const leaf = (name: string, count = 1): CallCount => ({...call(name), count})

export const ClassBadges: Story = {
    render: () => (
        <div className="pt-8">
            <Case label="Normal">
                <ClassBadge kind="Normal" />
            </Case>
            <Case label="Operational">
                <ClassBadge kind="Operational" />
            </Case>
            <Case label="Mandatory">
                <ClassBadge kind="Mandatory" />
            </Case>
            <Case label="unknown class">
                <ClassBadge kind="Custom" />
            </Case>
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        const badges = [...canvasElement.querySelectorAll<HTMLElement>('[data-case] [data-variant]')]
        expect(badges.map(b => [b.textContent, b.dataset.variant])).toEqual([
            ['Normal', 'idle'],
            ['Operational', 'primary'],
            ['Mandatory', 'muted'],
            ['Custom', 'idle'],
        ])
        const tips: [HTMLElement, string | null][] = [
            [badges[0], 'User extrinsic capped at the normal share of block weight and size'],
            [badges[1], 'System operation allowed to use the full block limits including reserved capacity'],
            [badges[2], 'Block inherent required to run in every block'],
            [badges[3], null],
        ]
        for (const [badge, tip] of tips) {
            await userEvent.hover(badge)
            if (tip) {
                await expect(await screen.findByRole('tooltip')).toHaveTextContent(tip)
                await userEvent.unhover(badge)
                await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
            } else {
                await expect(screen.queryByRole('tooltip')).toBeNull()
            }
        }
    },
}

export const ResultBadges: Story = {
    render: () => (
        <div className="pt-8">
            <Case label="not applied (null)">
                <ResultBadge success={null} />
            </Case>
            <Case label="success (tip ignored)">
                <ResultBadge success={true} tip="Ignored on success" />
            </Case>
            <Case label="failed without tip">
                <ResultBadge success={false} />
            </Case>
            <Case label="failed with error tip">
                <ResultBadge success={false} tip={<span>Balances.InsufficientBalance</span>} />
            </Case>
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        const badges = [...canvasElement.querySelectorAll<HTMLElement>('[data-case] [data-variant]')]
        expect(badges.map(b => [b.textContent, b.dataset.variant])).toEqual([
            ['Not applied', 'idle'],
            ['Success', 'pos'],
            ['Failed', 'neg'],
            ['Failed', 'neg'],
        ])
        for (const badge of badges.slice(0, 3)) {
            await userEvent.hover(badge)
            await expect(screen.queryByRole('tooltip')).toBeNull()
            await userEvent.unhover(badge)
        }
        await userEvent.hover(badges[3])
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Balances.InsufficientBalance')
        await userEvent.unhover(badges[3])
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    },
}

export const CallPills: Story = {
    render: () => (
        <div className="pt-8">
            <Case label="no inner call">
                <CallPill call={null} />
            </Case>
            <Case label="inner call">
                <CallPill call={call('Balances.transfer_keep_alive')} />
            </Case>
            <Case label="long method name">
                <CallPill call={call('Referenda.refund_submission_deposit')} />
            </Case>
            <Case label="narrow flex container">
                <div className="flex max-w-36" data-testid="narrow-pill">
                    <CallPill call={call('Referenda.refund_submission_deposit')} />
                </div>
            </Case>
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const row = (label: string) => canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!
        expect(within(row('no inner call')).getByText('—')).toBeVisible()
        expect(row('no inner call').querySelector('[data-variant]')).toBeNull()

        const inner = row('inner call').querySelector<HTMLElement>('[data-variant]')!
        expect(inner.textContent).toBe('transfer_keep_alive')
        await userEvent.hover(inner)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Balances.transfer_keep_alive')
        await userEvent.unhover(inner)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const long = row('long method name').querySelector<HTMLElement>('[data-variant]')!
        expect(long.textContent).toBe('refund_submission_deposit')
        await userEvent.hover(long)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Referenda.refund_submission_deposit')
        await userEvent.unhover(long)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        expectFits(canvas.getByTestId('narrow-pill'))
    },
}

export const CallCells: Story = {
    play: async ({canvasElement, userEvent}) => {
        const linesOf = (label: string) => {
            const cell = canvasElement.querySelector<HTMLElement>(`[data-case="${label}"] > div > div`)!
            return [...cell.children].map(el => el.textContent)
        }
        expect(linesOf('wraps nothing')).toEqual(['Balances.transfer_keep_alive'])
        expect(linesOf('empty leaves array')).toEqual(['Balances.transfer_keep_alive'])
        expect(linesOf('one inner call')).toEqual(['Proxy.proxy', 'Balances.transfer_keep_alive'])
        expect(linesOf('identical calls counted')).toEqual(['Utility.batch_all', '7× Balances.transfer_keep_alive'])
        expect(linesOf('different calls that fit')).toEqual(['Utility.batch_all', 'System.remark · Balances.transfer_keep_alive'])
        expect(linesOf('exact 46-char line fits')).toEqual(['Utility.batch_all', 'System.remark · Staking.chill_other_nominators'])
        expect(linesOf('47-char line truncates')).toEqual(['Utility.batch_all', 'System.remark · +1 more'])
        expect(linesOf('keeps two calls plus overflow')).toEqual(['Utility.batch_all', 'System.remark · Assets.mint · +1 more'])
        expect(linesOf('more calls than the line holds')).toEqual(['Utility.batch_all', 'Preimage.note_preimage · +2 more'])
        expect(linesOf('a payout batch')).toEqual(['Utility.batch_all', '526× Vesting.vested_transfer'])
        expect(linesOf('over a thousand identical calls')).toEqual(['Utility.batch_all', '1,234× Vesting.vested_transfer'])
        expect(linesOf('a call inside a batch')).toEqual(['Referenda.submit', 'in Utility.batch_all'])
        expect(linesOf('referendum zero')).toEqual(['Referenda.submit', 'in Referendum #0'])
        expect(linesOf('referendum with inner leaf')).toEqual(['Utility.batch_all', 'in Referendum #42', 'Treasury.spend'])

        const ref0 = canvasElement.querySelector<HTMLAnchorElement>('[data-case="referendum zero"] a')!
        expect(ref0.getAttribute('href')).toBe('/referendum/0')
        const ref42 = canvasElement.querySelector<HTMLAnchorElement>('[data-case="referendum with inner leaf"] a')!
        expect(ref42.getAttribute('href')).toBe('/referendum/42')

        const truncated = canvasElement.querySelector<HTMLElement>('[data-case="keeps two calls plus overflow"] > div > div > div:last-child')!
        await userEvent.hover(truncated)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('System.remark · Assets.mint · Balances.transfer_keep_alive')
        await userEvent.unhover(truncated)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        expectFits(...canvasElement.querySelectorAll('[data-case] > div'))
    },
    render: () => (
        <div className="pt-8">
            <Case label="wraps nothing">
                <CallCell call={call('Balances.transfer_keep_alive')} leaves={null} />
            </Case>
            <Case label="empty leaves array">
                <CallCell call={call('Balances.transfer_keep_alive')} leaves={[]} />
            </Case>
            <Case label="one inner call">
                <CallCell call={call('Proxy.proxy')} leaves={[leaf('Balances.transfer_keep_alive')]} />
            </Case>
            <Case label="identical calls counted">
                <CallCell call={call('Utility.batch_all')} leaves={[leaf('Balances.transfer_keep_alive', 7)]} />
            </Case>
            <Case label="different calls that fit">
                <CallCell call={call('Utility.batch_all')} leaves={[leaf('System.remark'), leaf('Balances.transfer_keep_alive')]} />
            </Case>
            <Case label="exact 46-char line fits">
                <CallCell call={call('Utility.batch_all')} leaves={[leaf('System.remark'), leaf('Staking.chill_other_nominators')]} />
            </Case>
            <Case label="47-char line truncates">
                <CallCell call={call('Utility.batch_all')} leaves={[leaf('System.remark'), leaf('Balances.force_unreserve_tokens')]} />
            </Case>
            <Case label="keeps two calls plus overflow">
                <CallCell call={call('Utility.batch_all')} leaves={[leaf('System.remark'), leaf('Assets.mint'), leaf('Balances.transfer_keep_alive')]} />
            </Case>
            <Case label="more calls than the line holds">
                <CallCell call={call('Utility.batch_all')} leaves={[leaf('Preimage.note_preimage'), leaf('Referenda.submit'), leaf('Referenda.set_metadata')]} />
            </Case>
            <Case label="a payout batch">
                <CallCell call={call('Utility.batch_all')} leaves={[leaf('Vesting.vested_transfer', 526)]} />
            </Case>
            <Case label="over a thousand identical calls">
                <CallCell call={call('Utility.batch_all')} leaves={[leaf('Vesting.vested_transfer', 1_234)]} />
            </Case>
            <Case label="a call inside a batch">
                <CallCell call={call('Referenda.submit')} leaves={null} within={call('Utility.batch_all')} />
            </Case>
            <Case label="referendum zero">
                <CallCell call={call('Referenda.submit')} leaves={null} referendum={0} />
            </Case>
            <Case label="referendum with inner leaf">
                <CallCell call={call('Utility.batch_all')} leaves={[leaf('Treasury.spend')]} referendum={42} />
            </Case>
        </div>
    ),
}
