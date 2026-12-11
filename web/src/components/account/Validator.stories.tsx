import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {fmtInt} from '@/lib/format'
import {CHAIN, validatorRow} from '../../../../mock/fixtures/accounts.js'
import {HEAD} from '../../../../mock/fixtures.js'
import {ValidatorTile} from './Validator'

const meta = {title: 'Pages/Account/Validator | Timeline'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const figureEl = (root: HTMLElement, label: string) => [...root.querySelectorAll('[data-slot=card-description]')].find(d => d.textContent === label)!.nextElementSibling as HTMLElement
const figure = (root: HTMLElement, label: string) => figureEl(root, label).textContent
const sectionOf = (root: HTMLElement, key: string) => root.querySelector<HTMLElement>(`[data-case="${key}"]`)!

export const TileStates: Story = {
    render: () => (
        <div className="space-y-6">
            <section data-case="active" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Active validator (auto-renewing lock)</div>
                <ValidatorTile v={validatorRow()} offline={0} equivocations={0} chain={CHAIN} head={HEAD} renewEvery="1d" />
            </section>
            <section data-case="pending" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Pending promotion (no active session yet)</div>
                <ValidatorTile v={validatorRow({active: false, lastActiveSession: null})} offline={0} equivocations={0} chain={CHAIN} head={HEAD} renewEvery="1d" />
            </section>
            <section data-case="exit-requested" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Exit requested (fixed lock expiry block)</div>
                <ValidatorTile v={validatorRow({active: true, status: 'ExitRequested'})} offline={0} equivocations={0} chain={CHAIN} head={HEAD} renewEvery="1d" />
            </section>
            <section data-case="kicked-equivocation" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Kicked for equivocation (cooldown elapsed)</div>
                <ValidatorTile
                    v={validatorRow({active: false, status: 'Kicked', kicked: {__kind: 'Equivocation'}, rejoinCooldown: HEAD - 1})}
                    offline={0}
                    equivocations={1}
                    chain={CHAIN}
                    head={HEAD}
                    renewEvery="1d"
                />
            </section>
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        const active = sectionOf(canvasElement, 'active')
        expect(figure(active, 'Status')).toBe('Active')
        expect(figureEl(active, 'Status').querySelector('[data-slot=badge]')!.getAttribute('data-variant')).toBe('pos')
        expect(figure(active, 'Locked')).toBe('100M NUMN')
        expect(figure(active, 'Lock expiry')).toBe('Auto-renews')
        expect(figure(active, 'Rejoin after')).toBe('—')
        expect(figure(active, 'Last active session')).toBe('#16,666')
        const autoRenews = within(active).getByText('Auto-renews')
        await userEvent.hover(autoRenews)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Renews every 1d')
        await userEvent.unhover(autoRenews)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const pending = sectionOf(canvasElement, 'pending')
        expect(figure(pending, 'Status')).toBe('Pending')
        expect(figureEl(pending, 'Status').querySelector('[data-slot=badge]')!.getAttribute('data-variant')).toBe('primary')
        expect(figure(pending, 'Last active session')).toBe('—')

        const exitRequested = sectionOf(canvasElement, 'exit-requested')
        expect(figure(exitRequested, 'Status')).toBe('Exit requested')
        expect(figureEl(exitRequested, 'Status').querySelector('[data-slot=badge]')!.getAttribute('data-variant')).toBe('warn')
        expect(figure(exitRequested, 'Lock expiry')).toBe(`#${fmtInt(HEAD + 120_960)}`)

        const kicked = sectionOf(canvasElement, 'kicked-equivocation')
        expect(figure(kicked, 'Status')).toBe('Kicked · Equivocation')
        expect(figureEl(kicked, 'Status').querySelector('[data-slot=badge]')!.getAttribute('data-variant')).toBe('neg')
        expect(figure(kicked, 'Rejoin after')).toBe('—')
        expect(figure(kicked, 'Equivocations (30d)')).toBe('1')
    },
}
