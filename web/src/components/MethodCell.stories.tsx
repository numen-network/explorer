import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import type {EvmTxMethod} from '@/lib/evmCallData'
import {MethodCell} from './MethodCell'

const meta = {
    title: 'Components/MethodCell',
    component: MethodCell,
} satisfies Meta<typeof MethodCell>
export default meta

const CASES: {label: string; method: EvmTxMethod | undefined}[] = [
    {label: 'Decoded call (builtin)', method: {kind: 'call', label: 'transfer', signature: 'transfer(address,uint256)', selector: '0xa9059cbb', source: 'builtin'}},
    {label: 'Decoded call (4byte)', method: {kind: 'call', label: 'transferRemote', signature: 'transferRemote(uint32,bytes32,uint256)', selector: '0x81b4e8b4', source: '4byte'}},
    {label: 'Long call name (truncated)', method: {kind: 'call', label: 'swapExactTokensForTokensSupportingFeeOnTransferTokens', signature: 'swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256,uint256,address[],address,uint256)', selector: '0x5c11d795', source: 'sourcify'}},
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
                <div key={c.label} className="flex flex-wrap items-center gap-3">
                    <span className="w-52 text-xs text-muted-foreground">{c.label}</span>
                    <MethodCell method={c.method} symbol="NUMN" />
                </div>
            ))}
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        await userEvent.hover(canvas.getByText('transferRemote'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('transferRemote(uint32,bytes32,uint256) · 4byte')
        await userEvent.unhover(canvas.getByText('transferRemote'))

        await userEvent.hover(canvas.getByText('Transfer'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Transfer NUMN')
        await userEvent.unhover(canvas.getByText('Transfer'))

        await expect(canvas.getByText('Create Contract')).toBeVisible()
        await expect(canvas.getByText('0x7c39d130')).toBeVisible()
        await expect(canvas.getAllByText('—')).toHaveLength(2)
    },
}
