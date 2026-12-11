import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor} from 'storybook/test'
import type {EvmTxMethod} from '@/lib/evmCallData'
import {expectFits} from '../../.storybook/fit'
import {MethodCell} from './MethodCell'

const meta = {
    title: 'Components/MethodCell',
    component: MethodCell,
} satisfies Meta<typeof MethodCell>
export default meta

const LONG_CALL = 'swapExactTokensForTokensSupportingFeeOnTransferTokens'
const LONG_SIG = `${LONG_CALL}(uint256,uint256,address[],address,uint256)`

const CASES: {label: string; method: EvmTxMethod | undefined}[] = [
    {label: 'Decoded call (builtin)', method: {kind: 'call', label: 'transfer', signature: 'transfer(address,uint256)', selector: '0xa9059cbb', source: 'builtin'}},
    {label: 'Decoded call (4byte)', method: {kind: 'call', label: 'transferRemote', signature: 'transferRemote(uint32,bytes32,uint256)', selector: '0x81b4e8b4', source: '4byte'}},
    {label: 'Decoded call (no signature)', method: {kind: 'call', label: 'multicall', signature: null, selector: '0xac9650d8', source: 'builtin'}},
    {label: 'Long call name (truncated)', method: {kind: 'call', label: LONG_CALL, signature: LONG_SIG, selector: '0x5c11d795', source: 'sourcify'}},
    {label: 'Native transfer', method: {kind: 'transfer', label: 'Transfer', signature: null, selector: null, source: null}},
    {label: 'Contract creation', method: {kind: 'create', label: 'Create Contract', signature: null, selector: null, source: null}},
    {label: 'Unknown 4-byte selector', method: {kind: 'unknown', label: '0x7c39d130', signature: null, selector: '0x7c39d130', source: null}},
    {label: 'Short input (none)', method: {kind: 'none', label: '—', signature: null, selector: null, source: null}},
    {label: 'Undefined method', method: undefined},
]

export const AllStates: StoryObj = {
    render: () => (
        <div className="flex flex-col gap-2.5 text-sm">
            {CASES.map(c => (
                <div key={c.label} className="grid grid-cols-1 items-center gap-x-3 gap-y-1 sm:grid-cols-[208px_minmax(0,1fr)]">
                    <span className="text-xs text-muted-foreground">{c.label}</span>
                    <div className="min-w-0">
                        <MethodCell method={c.method} symbol="NUMN" />
                    </div>
                </div>
            ))}
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const expectTip = async (el: HTMLElement, text: string) => {
            await userEvent.hover(el)
            expect((await screen.findByRole('tooltip')).textContent).toBe(text)
            await userEvent.unhover(el)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        }

        await expectTip(canvas.getByText('transfer'), 'transfer(address,uint256)')
        await expectTip(canvas.getByText('transferRemote'), 'transferRemote(uint32,bytes32,uint256) · 4byte')
        await expectTip(canvas.getByText('multicall'), 'multicall')

        const longBadge = canvas.getByText(LONG_CALL)
        expect(longBadge.scrollWidth).toBeGreaterThan(longBadge.clientWidth)
        await expectTip(longBadge, LONG_SIG)

        await expectTip(canvas.getByText('Transfer'), 'Transfer NUMN')

        const createBadge = canvas.getByText('Create Contract')
        await expect(createBadge).toBeVisible()
        await userEvent.hover(createBadge)
        expect(screen.queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(createBadge)

        const unknownBadge = canvas.getByText('0x7c39d130')
        await expect(unknownBadge).toBeVisible()
        await expectTip(unknownBadge, '0x7c39d130')

        await expect(canvas.getAllByText('—')).toHaveLength(2)
        expectFits(canvasElement.firstElementChild!, canvasElement.firstElementChild!.firstElementChild!)
    },
}
