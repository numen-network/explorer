import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import type {RegistrarRow} from '@/lib/gql'
import {numn} from '../../../../mock/fixtures.js'
import {CHAIN, REGISTRARS} from '../../../../mock/fixtures/accounts.js'
import {ReceivedJudgementsTable, type ReceivedJudgement} from './ReceivedJudgementsTable'

const meta = {title: 'Pages/Account/Identity | Judgements'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const seat = (registrar: number) => (REGISTRARS as RegistrarRow[]).find(r => r.index === registrar)
const verdict = (registrar: number, kind: string): ReceivedJudgement => ({registrar, kind, fee: kind === 'FeePaid' ? numn(2.5) : undefined, seat: seat(registrar)})

const table = (rows: ReceivedJudgement[]) => (
    <Card size="flush">
        <ReceivedJudgementsTable rows={rows} chain={CHAIN} />
    </Card>
)

const rowFor = (root: HTMLElement, registrar: number) => within(root).getByText(`#${registrar}`).closest('tr')!
const cells = (root: HTMLElement, registrar: number) => [...rowFor(root, registrar).cells].map(c => c.textContent)

export const Empty: Story = {
    render: () => table([]),
    play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

// a seated registrar names its account, a verdict with no fee reserves nothing
export const One: Story = {
    render: () => table([verdict(0, 'Reasonable')]),
    play: async ({canvasElement}) => expect(cells(canvasElement, 0)).toEqual(['#0Polaris Guild', 'Reasonable', '—']),
}

// missing registrar seat, unknown verdict kind fallback, and zero reserved fee
export const SeatAndVerdictFallbacks: Story = {
    render: () =>
        table([
            {registrar: 9, kind: 'Verified', fee: undefined, seat: undefined},
            {registrar: 1, kind: 'FeePaid', fee: '0', seat: seat(1)},
        ]),
    play: async ({canvasElement}) => {
        expect(cells(canvasElement, 9)).toEqual(['#9', 'Verified', '—'])
        expect(rowFor(canvasElement, 9).cells[1].querySelector('[data-slot=badge]')!.getAttribute('data-variant')).toBe('idle')
        expect(cells(canvasElement, 1)).toEqual(['#1Orbit Labs', 'FeePaid', '0 NUMN'])
        expect(rowFor(canvasElement, 1).cells[1].querySelector('[data-slot=badge]')!.getAttribute('data-variant')).toBe('idle')
    },
}
