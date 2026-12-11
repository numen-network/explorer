import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {evmMappedAccount} from '@/lib/evm'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, HEAD, identity, transfer} from '../../../../../mock/fixtures.js'
import {calldata, evmAddress, evmTx, exit, EXIT, SELECTOR, units} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, tabCount, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import EvmTxPage from './page'
import {alice, bob, plain, txPage, wrapped} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Transaction/Native transfers', ...pageMeta(EvmTxPage)}

const mapped = (h160: string) => ss58Encode(evmMappedAccount(h160, false), chainInfo.ss58)
const rows = (root: HTMLElement) => [...tabPanel(root, 'Transaction').querySelectorAll<HTMLElement>('[data-slot=card] .divide-y > *')]
const rowHrefs = (row: HTMLElement) => [...row.querySelectorAll('a[href^="/account/"]')].map(a => a.getAttribute('href'))

export const PlainValueTransfer: StoryObj = {
    ...txPage(plain),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Transaction'}))
        expect(nav.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Native transfers/)
        const listRows = rows(canvasElement)
        expect(listRows).toHaveLength(1)
        expect(rowHrefs(listRows[0])).toEqual([`/account/${mapped(bob)}`, `/account/${mapped(alice)}`])
        await expect(within(listRows[0]).getByText('12.5 NUMN')).toBeVisible()
    }),
}

const router = evmAddress(30)
const feeCollector = evmAddress(32)
const multiBase = evmTx(HEAD - 55, 1, {
    from: bob,
    to: router,
    value: units(10, 18),
    input: calldata(SELECTOR.swapExactETHForTokens, units(1_000, 18), 0x80, bob, 1_790_000_000, 2, wrapped.id, alice),
    gasLimit: '250000',
    gasUsed: '187654',
    ...exit(EXIT.returned),
})
const multiHop = {
    ...multiBase,
    extrinsic: {
        ...multiBase.extrinsic,
        transfers: [
            transfer(multiBase.block.height, 2, {
                from: {id: evmMappedAccount(bob, false), ...identity('Orbit Labs')},
                to: {id: evmMappedAccount(router, false)},
                amount: units(10, 18),
                call: {pallet: 'Ethereum', method: 'transact'},
                extrinsic: {id: multiBase.extrinsic.id},
            }),
            transfer(multiBase.block.height, 3, {
                from: {id: evmMappedAccount(router, false)},
                to: {id: evmMappedAccount(wrapped.id, false)},
                amount: units(9.97, 18),
                call: {pallet: 'Ethereum', method: 'transact'},
                extrinsic: {id: multiBase.extrinsic.id},
            }),
            transfer(multiBase.block.height, 4, {
                from: {id: evmMappedAccount(router, false)},
                to: {id: evmMappedAccount(feeCollector, false)},
                amount: units(0.03, 18),
                call: {pallet: 'Ethereum', method: 'transact'},
                extrinsic: {id: multiBase.extrinsic.id},
            }),
        ],
    },
}

export const Multiple: StoryObj = {
    ...txPage(multiHop),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Transaction'}))
        expect(nav.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Native transfers/)
        expect(tabCount(canvasElement, 'native')).toBe('3')
        const listRows = rows(canvasElement)
        expect(listRows).toHaveLength(3)
        expect(rowHrefs(listRows[0])).toEqual([`/account/${mapped(bob)}`, `/account/${mapped(router)}`])
        await expect(within(listRows[0]).getByText('Orbit Labs')).toBeVisible()
        await expect(within(listRows[0]).getByText('10 NUMN')).toBeVisible()
        expect(rowHrefs(listRows[1])).toEqual([`/account/${mapped(router)}`, `/account/${mapped(wrapped.id)}`])
        await expect(within(listRows[1]).getByText('9.97 NUMN')).toBeVisible()
        expect(rowHrefs(listRows[2])).toEqual([`/account/${mapped(router)}`, `/account/${mapped(feeCollector)}`])
        await expect(within(listRows[2]).getByText('0.03 NUMN')).toBeVisible()
    }),
}

const U128_MAX = ((1n << 128n) - 1n).toString()
const LONG_NAME = 'SuperLongUnbreakableSubstrateAccountDisplayNameWithoutSpaces'
const extremeNative = {
    ...multiBase,
    extrinsic: {
        ...multiBase.extrinsic,
        transfers: [
            transfer(multiBase.block.height, 2, {
                from: {id: evmMappedAccount(bob, false), ...identity(LONG_NAME)},
                to: {id: evmMappedAccount(router, false), ...identity('Longest display a chain can hold')},
                amount: U128_MAX,
                call: {pallet: 'Ethereum', method: 'transact'},
                extrinsic: {id: multiBase.extrinsic.id},
            }),
        ],
    },
}

export const ExtremeValues: StoryObj = {
    ...txPage(extremeNative),
    play: all(cardsFit, async ({canvasElement}) => {
        const listRows = rows(canvasElement)
        expect(listRows).toHaveLength(1)
        await expect(within(listRows[0]).getByText(LONG_NAME)).toBeVisible()
        await expect(within(listRows[0]).getByText('340,282,366,920,938,463,463.374607431768211455 NUMN')).toBeVisible()
    }),
}
