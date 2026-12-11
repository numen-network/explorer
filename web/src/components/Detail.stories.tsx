import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {CHAIN, SUBJECT_EVM} from '../../../mock/fixtures/accounts.js'
import {account, chainInfo, numn} from '../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectOneLine, expectWholeWords} from '../../.storybook/fit'
import AddressText from './AddressText'
import Balance from './Balance'
import CopyBtn from './CopyBtn'
import {DetailCard, DetailRow, JsonBlock, NONE, SELF} from './Detail'

const meta = {title: 'Components/Detail'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const HASH = '0x568b1433558b12a0588b1759578b15c65a8b1a7f598b18ec5c8b1da55b8b1c12'
const ADDRESS = ss58Encode(account(1), chainInfo.ss58)

const ARGS = {
    dest: {__kind: 'Id', value: '0xa1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1'},
    value: '1642333333000000000000',
    calls: Array.from({length: 12}, (_, i) => ({__kind: 'Balances', value: {__kind: 'transfer_keep_alive', dest: `0x${String(i).repeat(64).slice(0, 64)}`, value: String(i * 1e18)}})),
}

export const CardsAndPlaceholders: Story = {
    render: () => (
        <div className="space-y-4">
            <DetailCard title="Overview">
                <DetailRow label="Block">1,000,000</DetailRow>
                <DetailRow label="Hash">
                    {HASH}
                    <CopyBtn text={HASH} />
                </DetailRow>
                <DetailRow label="Author">
                    <AddressText addr={ADDRESS} full />
                    <CopyBtn text={ADDRESS} />
                </DetailRow>
            </DetailCard>
            <DetailCard>
                <DetailRow label="Finalized">Yes</DetailRow>
                <DetailRow label="Spec version">100</DetailRow>
                <DetailRow label="Extrinsic">{NONE}</DetailRow>
                <DetailRow label="Beneficiary">{SELF}</DetailRow>
            </DetailCard>
        </div>
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const [titled, untitled] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expect(titled.firstElementChild?.textContent).toBe('Overview')
        expect(untitled.firstElementChild?.textContent).toContain('Finalized')
        expect(canvas.getByText('—')).toHaveClass('text-dim')
        expect(canvas.getByText('self')).toHaveClass('text-dim')
    }),
}

export const LongUnbrokenValue: Story = {
    render: () => (
        <DetailCard>
            <DetailRow label="Logs">{'0x0661757261' + 'ab'.repeat(160)}</DetailRow>
        </DetailCard>
    ),
    play: cardsFit,
}

const LONG_LABEL = 'A label long enough to wrap in its column'

export const LongLabelWraps: Story = {
    render: () => (
        <DetailCard>
            <DetailRow label={LONG_LABEL}>value</DetailRow>
        </DetailCard>
    ),
    play: all(cardsFit, async ({canvas}) => {
        const label = document.createRange()
        label.selectNodeContents(canvas.getByText(LONG_LABEL))
        expect(new Set([...label.getClientRects()].map(r => Math.round(r.top))).size).toBeGreaterThan(1)
    }),
}

const NOTE = 'mapped account of this H160'
const PROSE = "minted reward plus the miner's cut of any fees and tips paid here"

// a card narrower than every value in it, words wrap whole and the address
// breaks where the line runs out
export const WrapsBetweenWords: Story = {
    render: () => (
        <div className="max-w-[480px]">
            <DetailCard>
                <DetailRow label="EVM origin">
                    <span className="text-primary">{SUBJECT_EVM}</span> <span className="ml-1 text-xs text-dim">{NOTE}</span>
                </DetailRow>
                <DetailRow label="Balance">
                    <Balance planck={numn(1_250_005.41)} chain={CHAIN} />
                </DetailRow>
                <DetailRow label="Reward">{PROSE}</DetailRow>
            </DetailCard>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        expectWholeWords(canvas.getByText(NOTE), canvas.getByText(/NUMN$/), canvas.getByText(PROSE))
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

export const JsonBlocks: Story = {
    render: () => (
        <DetailCard>
            <DetailRow label="Null">
                <JsonBlock value={null} />
            </DetailRow>
            <DetailRow label="Undefined">
                <JsonBlock value={undefined} />
            </DetailRow>
            <DetailRow label="Zero">
                <JsonBlock value={0} />
            </DetailRow>
            <DetailRow label="False">
                <JsonBlock value={false} />
            </DetailRow>
            <DetailRow label="Small">
                <JsonBlock value={{remark: '0x46756e64206120636f6d6d756e697479207472616e736c6174696f6e20737072696e74'}} />
            </DetailRow>
            <DetailRow label="Tall">
                <JsonBlock value={ARGS} />
            </DetailRow>
        </DetailCard>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card] > div')]
        const valueOf = (label: string) => rows.find(r => r.firstElementChild?.textContent === label)!.lastElementChild!

        for (const label of ['Null', 'Undefined']) {
            const box = valueOf(label)
            expect(box.textContent).toBe('—')
            expect(box.querySelector('pre')).toBeNull()
        }

        expect(valueOf('Zero').querySelector('pre')?.textContent).toBe('0')
        expect(valueOf('False').querySelector('pre')?.textContent).toBe('false')

        const small = valueOf('Small').querySelector('pre')!
        expect(small.scrollHeight).toBeLessThanOrEqual(small.clientHeight)

        const tall = valueOf('Tall').querySelector('pre')!
        expect(tall.scrollHeight).toBeGreaterThan(tall.clientHeight)
    }),
}

const ROW_TIP = 'Message along with the extrinsic'

export const RowWithTip: Story = {
    render: () => (
        <DetailCard>
            <DetailRow label="Note" tip={ROW_TIP}>
                Invoice #42
            </DetailRow>
        </DetailCard>
    ),
    play: all(cardsFit, async ({canvas, userEvent}) => {
        await userEvent.hover(canvas.getByLabelText(ROW_TIP))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(ROW_TIP)
    }),
}

const WIDE_LABEL = 'Deployment Information'
const WIDE_TIP = "Displays the contract's deployer address, deployment block, deployment time, and the deployment transaction"

export const WideLabel: Story = {
    render: () => (
        <DetailCard title="Overview" className="sm:[--detail-label:12rem]">
            <DetailRow label={WIDE_LABEL} tip={WIDE_TIP}>
                #637,180
            </DetailRow>
        </DetailCard>
    ),
    play: all(cardsFit, async ({canvas}) => {
        const label = canvas.getByText(WIDE_LABEL, {selector: 'div'})
        if (matchMedia('(min-width: 40rem)').matches) {
            expect(Math.round(label.getBoundingClientRect().width)).toBe(192)
            expectOneLine(label)
        }
    }),
}
