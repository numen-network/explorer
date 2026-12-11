import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {CHAIN, MAX_U128} from '../../../../mock/fixtures/accounts.js'
import {all, cardsFit, columnTexts} from '../../../.storybook/fit'
import Locks from './Locks'
import type {LockRow} from './shared'

const meta = {title: 'Pages/Account/Locks'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const NUMN = 10n ** 18n

// one row per way the Unlocks column reads, a block, a thing that happens, a refund either way, nothing known and a plain reserve
const EVERY_KIND: LockRow[] = [
    {kind: 'Frozen', source: 'Vesting', amount: 400_000n * NUMN, until: 1_400_000, freedBy: 'until the schedule finishes paying out'},
    {kind: 'Frozen', source: 'Validator stake', amount: 100_000_000n * NUMN, until: null, freedBy: 'until the stake lock expires'},
    {kind: 'Frozen', source: 'democrac', amount: BigInt(MAX_U128), until: null},
    {kind: 'Reserved', source: 'Identity deposit', href: '/account/x?tab=timeline', amount: 5_410_000_000_000_000_000n, until: null, freedBy: 'until the identity is cleared'},
    {kind: 'Reserved', source: 'Referendum #1 decision deposit', href: '/referendum/1', amount: 1_000n * NUMN, until: null, refund: 'now'},
    {kind: 'Reserved', source: 'Referendum #0 submission deposit', href: '/referendum/0', amount: 5n * NUMN, until: null, refund: 'never'},
    {kind: 'Reserved', source: 'Session hold', amount: NUMN, until: null},
    {kind: 'Reserved', source: 'Unattributed', amount: 1n, until: null, unattributed: true},
]

export const EveryUnlockAndLink: Story = {
    render: () => <Locks rows={EVERY_KIND} chain={CHAIN} />,
    play: all(cardsFit, async ({canvasElement}) => {
        const canvas = within(canvasElement)
        expect(columnTexts(canvasElement, 'Kind')).toEqual(['Frozen', 'Frozen', 'Frozen', 'Reserved', 'Reserved', 'Reserved', 'Reserved', 'Reserved'])
        expect(columnTexts(canvasElement, 'Unlocks')).toEqual([
            'until #1,400,000',
            'until the stake lock expires',
            '—',
            'until the identity is cleared',
            'Refundable now',
            'Never refunded',
            '—',
            'the chain records no reason for a plain reserve',
        ])
        expect(canvas.getByRole('link', {name: 'Identity deposit'})).toHaveAttribute('href', '/account/x?tab=timeline')
        expect(canvas.getByRole('link', {name: 'Referendum #1 decision deposit'})).toHaveAttribute('href', '/referendum/1')
        expect(canvas.getByRole('link', {name: 'Referendum #0 submission deposit'})).toHaveAttribute('href', '/referendum/0')
        expect(canvas.queryByRole('link', {name: 'Session hold'})).toBeNull()
        expect(canvas.queryByRole('link', {name: 'democrac'})).toBeNull()
        expect(canvas.queryByRole('link', {name: 'Unattributed'})).toBeNull()
    }),
}

const DUPLICATE_HOLDS: LockRow[] = [
    {id: 'hold-Session.KeyDeposit-0', kind: 'Reserved', source: 'Session hold', amount: 3n * NUMN, until: null},
    {id: 'hold-Session.ExtraDeposit-1', kind: 'Reserved', source: 'Session hold', amount: 7n * NUMN, until: null},
    {kind: 'Reserved', source: 'Custom hold', amount: 2n * NUMN, until: null},
    {kind: 'Reserved', source: 'Custom hold', amount: 5n * NUMN, until: null},
]

// multiple unmapped holds in one pallet keep distinct row keys and render every row
export const DuplicateHoldSources: Story = {
    render: () => <Locks rows={DUPLICATE_HOLDS} chain={CHAIN} />,
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Source')).toEqual(['Session hold', 'Session hold', 'Custom hold', 'Custom hold'])
        expect(columnTexts(canvasElement, 'Amount')).toEqual(['3 NUMN', '7 NUMN', '2 NUMN', '5 NUMN'])
    }),
}
