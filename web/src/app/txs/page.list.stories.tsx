import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {parseAbi, toFunctionSelector} from 'viem'
import {bytecode, calldata, evmAddress, evmTx, exit, EXIT, REVERT, reviveTx, SELECTOR, units, WTMR} from '../../../../mock/fixtures/evm.js'
import {HEAD} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {fourbyte, fourbyteDown} from '../../../.storybook/fourbyte'
import {pageMeta} from '../../../.storybook/page'
import {sourcifyByAddress, sourcifyDown} from '../../../.storybook/sourcify'
import TxsPage from './page'
import {CONTRACT_ADDR, HYPERLANE_BRIDGE, LP_TOKEN, txsStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/EVM Transactions/List', ...pageMeta(TxsPage), decorators: [wellKnown]}

const BRIDGE_ABI = parseAbi(['function transferRemote(uint32 destination, bytes32 recipient, uint256 amount)'])
const TRANSFER_REMOTE_SEL = toFunctionSelector(BRIDGE_ABI[0]).toLowerCase()
const FOURBYTE_SEL = toFunctionSelector('function claimRewards(uint256)').toLowerCase()
const UNKNOWN_SEL = '0x7c39d130'

const MIXED_ROWS = [
    // Sourcify verified method call to well-known contract (confirming block > finalizedHead)
    evmTx(HEAD - 1, 0, {
        from: evmAddress(1),
        to: HYPERLANE_BRIDGE,
        value: units(1_359, 18),
        input: calldata(TRANSFER_REMOTE_SEL, 8453, evmAddress(2), units(1_359, 18)),
        gasUsed: '85079',
        gasPrice: '360000000000',
        timestamp: '2026-11-20T11:59:20.000Z',
        extrinsic: {fee: '30628440000000000', tip: '0'},
    }),
    // Builtin ERC20 approve call on token with logo
    evmTx(HEAD - 5, 0, {
        from: evmAddress(2),
        to: WTMR.id,
        value: '0',
        input: calldata(SELECTOR.approve, HYPERLANE_BRIDGE, units(500, 1)),
        timestamp: '2026-11-20T11:58:40.000Z',
        extrinsic: {fee: '46120000000000000', tip: '1000000000000000'},
    }),
    // 4byte resolved method call on LP contract
    evmTx(HEAD - 10, 0, {
        from: evmAddress(3),
        to: LP_TOKEN.id,
        value: '0',
        input: calldata(FOURBYTE_SEL, 42),
        timestamp: '2026-11-20T11:57:50.000Z',
    }),
    // Plain native transfer
    evmTx(HEAD - 15, 0, {
        from: evmAddress(4),
        to: evmAddress(5),
        value: units(2_500, 18),
        input: '0x',
        timestamp: '2026-11-20T11:57:00.000Z',
    }),
    // Contract creation with contractAddress
    evmTx(HEAD - 20, 0, {
        from: evmAddress(6),
        to: null,
        contractAddress: CONTRACT_ADDR,
        value: '0',
        input: bytecode(256),
        gasLimit: '3000000',
        gasUsed: '756000',
        ...exit(EXIT.returned),
        timestamp: '2026-11-20T11:56:10.000Z',
    }),
    // Unknown 4-byte selector with Frontier OutOfGas failure
    evmTx(HEAD - 25, 0, {
        from: evmAddress(7),
        to: CONTRACT_ADDR,
        value: units(110, 18),
        input: calldata(UNKNOWN_SEL, 1),
        ...exit(EXIT.outOfGas),
        timestamp: '2026-11-20T11:55:20.000Z',
    }),
    // Revive failed contract creation with null contractAddress and dispatchError
    reviveTx(HEAD - 30, 0, {
        from: evmAddress(8),
        to: null,
        contractAddress: null,
        value: '0',
        input: bytecode(128),
        dispatchError: REVERT.contractReverted,
        timestamp: '2026-11-20T11:54:30.000Z',
    }),
    // Short (<4 bytes) calldata with null fee/tip
    evmTx(HEAD - 35, 0, {
        from: evmAddress(9),
        to: evmAddress(10),
        value: '0',
        input: '0x1234',
        inputSelector: null,
        timestamp: '2026-11-20T11:53:40.000Z',
        extrinsic: {fee: null, tip: null},
    }),
    // Frontier Revert failure
    evmTx(HEAD - 40, 0, {
        from: evmAddress(11),
        to: WTMR.id,
        value: '0',
        input: calldata(SELECTOR.transfer, evmAddress(12), units(99, 1)),
        ...exit(EXIT.reverted),
        timestamp: '2026-11-20T11:52:50.000Z',
    }),
    // Frontier Fatal failure
    evmTx(HEAD - 45, 0, {
        from: evmAddress(12),
        to: evmAddress(13),
        value: units(1, 18),
        input: '0x',
        ...exit(EXIT.notSupported),
        timestamp: '2026-11-20T11:52:00.000Z',
    }),
    // Revive failure without dispatchError renders bare badge without tooltip
    reviveTx(HEAD - 50, 0, {
        from: evmAddress(13),
        to: CONTRACT_ADDR,
        value: '0',
        input: calldata(UNKNOWN_SEL, 2),
        success: false,
        dispatchError: null,
        timestamp: '2026-11-20T11:51:10.000Z',
    }),
]

const MIXED_MSW = [
    sourcifyByAddress({[HYPERLANE_BRIDGE]: {body: {match: 'exact_match', abi: BRIDGE_ABI}}}),
    fourbyte({functions: {[FOURBYTE_SEL]: [{name: 'claimRewards(uint256)'}]}}),
]

export const Empty: StoryObj = {
    ...txsStory([], {total: 0}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('A total of 0 transactions')).toBeVisible()
        await expect(canvas.getByText('No EVM transactions yet.')).toBeVisible()
    }),
}

export const One: StoryObj = {
    ...txsStory([MIXED_ROWS[3]], {total: 1}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 1 transaction')).toBeVisible()
        expect(columnTexts(canvasElement, 'Value (NUMN)')).toEqual(['2,500'])
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Success'])
        expectPagersFit(canvasElement)
    }),
}

// exercises Sourcify/builtin/4byte/unknown/transfer/create/short methods, labels, Frontier & Revive errors, and null fee
export const Many: StoryObj = {
    ...txsStory(MIXED_ROWS, {total: MIXED_ROWS.length, msw: MIXED_MSW}),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        await expect(canvas.getByText(`A total of ${MIXED_ROWS.length} transactions`)).toBeVisible()
        expect(columnTexts(canvasElement, /^Transaction Type/)).toEqual([
            'transferRemote',
            'approve',
            'claimRewards',
            'Transfer',
            'Create Contract',
            UNKNOWN_SEL,
            'Create Contract',
            '—',
            'transfer',
            'Transfer',
            UNKNOWN_SEL,
        ])
        expect(columnTexts(canvasElement, 'Result')).toEqual([
            'Success',
            'Success',
            'Success',
            'Success',
            'Success',
            'Error',
            'Revert',
            'Success',
            'Revert',
            'Fatal',
            'Revert',
        ])
        expect(columnTexts(canvasElement, 'Fee (NUMN)')[1]).toBe('0.04712')
        expect(columnTexts(canvasElement, 'Fee (NUMN)')[7]).toBe('—')
        expect(columnTexts(canvasElement, 'To')[0]).toContain('Hyperlane Bridge')
        expect(columnTexts(canvasElement, 'To')[4]).toMatch(/^create → SC 0x/)
        expect(columnTexts(canvasElement, 'To')[6]).toBe('create')

        const bodyRows = [...canvas.getByRole('table').querySelectorAll<HTMLElement>('tbody tr')]
        const resultCell = (rowIndex: number) => bodyRows[rowIndex].lastElementChild as HTMLElement

        const checkTip = async (rowIndex: number, label: string, tip: string) => {
            const badge = within(resultCell(rowIndex)).getByText(label)
            await userEvent.hover(badge)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(tip)
            await userEvent.unhover(badge)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        }

        await checkTip(5, 'Error', 'OutOfGas')
        await checkTip(6, 'Revert', 'Revive.ContractReverted')
        await checkTip(8, 'Revert', 'Reverted')
        await checkTip(9, 'Fatal', 'NotSupported')

        const bareRevertCell = resultCell(10)
        expect(bareRevertCell.querySelector('[data-slot=tooltip-trigger]')).toBeNull()
        const bareRevert = within(bareRevertCell).getByText('Revert')
        await userEvent.hover(bareRevert)
        await expect(screen.queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(bareRevert)

        expectPagersFit(canvasElement)
    }),
}

const TWENTY = Array.from({length: 20}, (_, i) =>
    evmTx(HEAD - 5 - i * 3, 0, {
        from: evmAddress(i % 10),
        to: evmAddress((i % 10) + 10),
        value: units((i + 1) * 12.5, 18),
        timestamp: `2026-11-20T11:${String(59 - i).padStart(2, '0')}:00.000Z`,
    })
)

// exact 10,000 total stays uncapped without the Latest 10,000 notice
export const Pagination: StoryObj = {
    ...txsStory(TWENTY, {total: 10_000, searchParams: {page: '2'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 10,000 transactions')).toBeVisible()
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(pager.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(pager.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', 'false')
        await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'false')
        await expect(canvas.queryByText(/^Latest /)).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

// totals over 10,000 show Latest 10,000 and clamp requests past page 500 back to the last reachable page
export const CappedAtTenThousand: StoryObj = {
    ...txsStory(TWENTY, {total: 10_001, searchParams: {page: '501'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 10,001 transactions')).toBeVisible()
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {name: 'last page, page 500', current: 'page'})).toBeVisible()
        await expect(pager.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', 'false')
        await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...txsStory([], {total: 454, searchParams: {page: '99'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 454 transactions')).toBeVisible()
        await expect(canvas.getByText('No EVM transactions yet.')).toBeVisible()
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {name: 'last page, page 23'})).toBeVisible()
        expect(canvasElement.querySelector('[data-slot=pagination] [aria-current="page"]')).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const UpstreamsDown: StoryObj = {
    ...txsStory([MIXED_ROWS[0], MIXED_ROWS[1], MIXED_ROWS[2]], {total: 3, msw: [sourcifyDown, fourbyteDown]}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, /^Transaction Type/)).toEqual([TRANSFER_REMOTE_SEL, 'approve', FOURBYTE_SEL])
        expectPagersFit(canvasElement)
    }),
}

export const Extremes: StoryObj = {
    ...txsStory(
        [
            evmTx(HEAD - 2, 0, {
                from: evmAddress(1),
                to: HYPERLANE_BRIDGE,
                value: '15388900448275479983615',
                input: calldata(SELECTOR.swapExactETHForTokens, 1, 2, 3, 4),
                timestamp: '2026-11-20T11:58:00.000Z',
                extrinsic: {fee: '987654321012345678', tip: '123456789000000'},
            }),
        ],
        {total: 1}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Value (NUMN)')).toEqual(['15,388.900448275479983615'])
        expect(columnTexts(canvasElement, 'Fee (NUMN)')).toEqual(['0.987777777801345678'])
    }),
}
