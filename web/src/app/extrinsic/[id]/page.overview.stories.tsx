import type {StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, screen, waitFor, within} from 'storybook/test'
import {chainInfo, squidId} from '../../../../../mock/fixtures.js'
import {batchAll, evmTransact, evmTxHash, failedTransfer, failedVoteRemoval, mined, pick, signedCall, timestampSet, tipped, transfer} from '../../../../../mock/fixtures/blocks.js'
import {all, cardsFit, expectAddressForm, expectDotsBetweenFacts, expectFits, expectNamedNavs, expectNoHangingDots, expectTimesFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import ExtrinsicPage from './page'
import {Spec, H, of, detail, wasm} from './page.stories.helpers'

export default {title: 'Pages/Extrinsic/Overview', ...pageMeta(ExtrinsicPage)}

// fmtBalance prints every digit, so a shown amount reads back to its planck
function planck(text: string) {
    const [whole, frac = ''] = text.replace(/[^\d.]/g, '').split('.')
    return BigInt(whole + frac.padEnd(chainInfo.decimals, '0'))
}

// the fee lines agree with the balance events of the same extrinsic. the sender
// gets back what it was charged over the fee and the tip, the fee splits
// between the miner and the treasury, and the tip reaches the miner whole
function feesAddUp(spec: Spec, options?: Parameters<typeof detail>[1]): StoryObj {
    const scene = mined(H, [timestampSet, spec])
    const picked = pick(scene, 1)
    const events: {pallet: string; method: string; args: unknown}[] = picked.events
    const balances = (method: string) => events.filter(e => e.pallet === 'Balances' && e.method === method).map(e => e.args as {who: string; amount: string})
    const moved = (method: string, who: string) => balances(method).filter(a => a.who === who).reduce((sum, a) => sum + BigInt(a.amount), 0n)
    const [{who: payer}] = balances('Withdraw')
    const author = scene.block.author.id
    const feePaid = events.find(e => e.method === 'TransactionFeePaid')?.args as {actualFee: string} | undefined
    const withdrawn = moved('Withdraw', payer)
    const paid = feePaid ? BigInt(feePaid.actualFee) : withdrawn - moved('Deposit', payer)
    const refund = withdrawn - paid
    return {
        ...detail(picked, options),
        play: async ({canvas}) => {
            const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
            const fee = planck(value('Fee').firstChild!.textContent!)
            const toMiner = planck(within(value('Fee')).getByText(/^to miner/).textContent!)
            const toTreasury = planck(within(value('Fee')).getByText(/^to treasury/).textContent!)
            const tip = planck(value('Tip').firstChild!.textContent!)
            expect(fee + tip).toBe(paid)
            expect(toMiner + toTreasury).toBe(fee)
            expect(toMiner + tip + (payer === author ? refund : 0n)).toBe(moved('Deposit', author))
            expect(toTreasury).toBe(moved('Deposit', chainInfo.treasuryAccount))
            await expect(within(value('Tip')).getByText('to miner')).toBeVisible()
        },
    }
}

const whale = (height: number) => transfer(height, {fee: 987_654_321_987_654_321_987_654n, tip: 1_234_567_891_234_567_891_234_567n})

const applyUpgrade = (height: number) =>
    signedCall(height, 'System.apply_authorized_upgrade', {code: wasm}, {fee: 0n, refTime: 2_000_000_000_000, proofSize: 5_242_880, dispatchClass: 'Operational', paysFee: 'No', events: [['System.CodeUpdated', null]]})

// the signer keeps its full address and wraps it inside its row, and the
// timestamp breaks after its age inside its own
export const Transfer: StoryObj = {
    ...detail(of(transfer)),
    play: async ({canvas, canvasElement, userEvent}) => {
        const card = canvasElement.querySelector('[data-slot=card]')!
        const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
        expectAddressForm(card)
        expectFits(card, card.querySelector('a[href^="/account/"]')!.closest('[data-slot=card] > *')!)
        expectTimesFit(card)
        expectNoHangingDots(card)
        expectDotsBetweenFacts(card)

        await expect(value('Weight')).toHaveTextContent('291,005,000 ref_time')
        await expect(value('Weight')).toHaveTextContent('3,593 proof_size')
        await expect(value('Class')).toHaveTextContent(/^Normal$/)

        await userEvent.hover(within(value('Weight')).getByText('291,005,000'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Weight consumed by this extrinsic')
        await userEvent.hover(within(value('Class')).getByText('Normal'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('User extrinsic capped at the normal share of block weight and size')
    },
}

export const TransferWithTip = feesAddUp(tipped)

const funded = of(transfer)
const [payment] = funded.extrinsics

export const ValidatorPotFee: StoryObj = {
    ...detail({
        ...funded,
        extrinsics: [{...payment, block: {...payment.block, specVersion: 10400}, validatorPotFee: payment.treasuryFee, treasuryFee: '0'}],
    }),
    play: all(cardsFit, async ({canvas}) => {
        const fee = canvas.getByText('Fee').nextElementSibling as HTMLElement
        const recipient = within(fee).getByText(/^to validator pot/)
        expect(planck(recipient.textContent!)).toBe(BigInt(payment.treasuryFee))
        expect(within(fee).queryByText(/^to treasury/)).toBeNull()
    }),
}

export const Unsigned: StoryObj = {
    ...detail(pick(mined(H, [timestampSet]), 0)),
    play: async ({canvas, userEvent}) => {
        const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
        await expect(canvas.queryByRole('navigation', {name: 'Signer extrinsics'})).toBeNull()
        await expect(value('Signer')).toHaveTextContent(/^unsigned$/)
        await expect(value('Fee')).toHaveTextContent(/^—$/)
        await expect(value('Tip')).toHaveTextContent(/^—$/)
        await expect(value('Weight')).toHaveTextContent('241,801,000 ref_time')
        await expect(value('Weight')).toHaveTextContent('1,493 proof_size')
        await expect(value('Class')).toHaveTextContent(/^Mandatory$/)
        await userEvent.hover(within(value('Class')).getByText('Mandatory'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Block inherent required to run in every block')
    },
}

const evmBase = feesAddUp(evmTransact, {evm: true})
export const EvmTransact: StoryObj = {
    ...evmBase,
    play: all(evmBase.play!, cardsFit, async ({canvas}) => {
        const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
        await expect(canvas.queryByRole('navigation', {name: 'Signer extrinsics'})).toBeNull()
        await expect(value('Class')).toHaveTextContent(/^Normal$/)
        await expect(within(value('EVM view')).getByRole('link', {name: evmTxHash(H)})).toHaveAttribute('href', `/tx/${evmTxHash(H)}`)
    }),
}

export const RuntimeUpgradeFeeWaived: StoryObj = {
    ...detail(of(applyUpgrade)),
    play: async ({canvas, userEvent}) => {
        const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
        await expect(value('Weight')).toHaveTextContent('2,000,000,000,000 ref_time')
        await expect(value('Weight')).toHaveTextContent('5,242,880 proof_size')
        await expect(value('Class')).toHaveTextContent('Operational')
        await expect(value('Class')).toHaveTextContent('Pays no fee')
        await userEvent.hover(within(value('Class')).getByText('Operational'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('System operation allowed to use the full block limits including reserved capacity')
    },
}

const whaleBase = feesAddUp(whale)
export const ExtremeFeeAndTip: StoryObj = {
    ...whaleBase,
    play: all(whaleBase.play!, cardsFit),
}

const errorRow = (canvas: ReturnType<typeof within>) => within(canvas.getByText('Error').nextElementSibling as HTMLElement)

// a module error reads by the pallet, the error name and the doc its metadata keeps
export const ErrorFromModule: StoryObj = {
    ...detail(of(failedVoteRemoval)),
    play: async ({canvas, userEvent}) => {
        const row = errorRow(canvas)
        await expect(canvas.getAllByText('Failed')[0]).toBeVisible()
        await expect(row.getByText('Module')).toBeVisible()
        await expect(row.getByText('ConvictionVoting.NotVoter')).toBeVisible()
        await expect(row.getByText('Docs')).toBeVisible()
        await expect(row.getByText('The given account did not vote on the poll.')).toBeVisible()
        await userEvent.click(row.getByRole('tab', {name: 'JSON'}))
        await expect(row.getByText(/"0x01000000"/)).toBeVisible()
        await waitFor(() => expect(row.queryByText('Docs')).toBeNull())
        await userEvent.click(row.getByRole('tab', {name: 'Table'}))
    },
}

export const ErrorFromToken: StoryObj = {
    ...detail(of(failedTransfer)),
    play: async ({canvas}) => {
        const row = errorRow(canvas)
        await expect(canvas.getAllByText('Failed')[0]).toBeVisible()
        await expect(row.getByText('Token')).toBeVisible()
        await expect(row.getByText('FundsUnavailable')).toBeVisible()
        await expect(row.queryByText('Docs')).toBeNull()
    },
}

const failedUnknown = (() => {
    const base = of(failedVoteRemoval)
    const unknownSpec = <T extends {block: object}>(row: T) => ({...row, block: {...row.block, specVersion: 999}})
    return {...base, extrinsics: base.extrinsics.map(unknownSpec), calls: base.calls.map(unknownSpec), events: base.events.map(unknownSpec)}
})()

export const ErrorUnknownRuntime: StoryObj = {
    ...detail(failedUnknown),
    play: all(cardsFit, async ({canvas}) => {
        const row = errorRow(canvas)
        await expect(canvas.getAllByText('Failed')[0]).toBeVisible()
        expect(row.queryByRole('tab', {name: 'Table'})).toBeNull()
        await expect(row.getByText(/"Module"/)).toBeVisible()
        await expect(row.getByText(/"0x01000000"/)).toBeVisible()
    }),
}

export const AdjacentBySigner: StoryObj = {
    ...detail(of(transfer), {prev: squidId(H - 5, 2), next: squidId(H + 3, 1)}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expectNamedNavs(canvasElement)
        expectFits(canvasElement.querySelector('h1')!.parentElement!)
        const nav = within(canvas.getByRole('navigation', {name: 'Signer extrinsics'}))
        const prev = nav.getByRole('link', {name: 'View previous extrinsic by signer'})
        const next = nav.getByRole('link', {name: 'View next extrinsic by signer'})
        await expect(prev).toHaveAttribute('href', `/extrinsic/${H - 5}-2`)
        await expect(next).toHaveAttribute('href', `/extrinsic/${H + 3}-1`)
        await userEvent.hover(prev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('View previous extrinsic by signer')
        await userEvent.hover(next)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('View next extrinsic by signer')
    },
}

export const OnlyBySigner: StoryObj = {
    ...detail(of(transfer)),
    play: async ({canvas, userEvent}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Signer extrinsics'}))
        const prev = nav.getByRole('link', {name: 'No previous extrinsic found by signer'})
        const next = nav.getByRole('link', {name: 'No new extrinsic found by signer'})
        await expect(prev).toHaveAttribute('aria-disabled', 'true')
        await expect(prev).not.toHaveAttribute('href')
        await expect(next).toHaveAttribute('aria-disabled', 'true')
        await expect(next).not.toHaveAttribute('href')
        await userEvent.hover(prev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No previous extrinsic found by signer')
        await userEvent.unhover(prev)
        await userEvent.hover(next)
        await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('No new extrinsic found by signer'))
    },
}

const textHex = (text: string) =>
    `0x${Array.from(new TextEncoder().encode(text), b => b.toString(16).padStart(2, '0')).join('')}`

const remarkCall = (remark: string, method: 'remark' | 'remark_with_event' = 'remark') => (height: number) =>
    signedCall(height, `System.${method}`, {remark})

const NOTE_TEXT = 'Invoice #2026-0815 payout\nQ3 contributor settlement'
const AT_TEXT_LIMIT = `${'界'.repeat(1365)}a`
const OVER_TEXT_LIMIT = `${'😀'.repeat(1024)}!`
const BINARY_64 = `0x01${'ab'.repeat(63)}`
const BINARY_65 = `0x01${'ab'.repeat(64)}`
const CONTROL_CHAR_HEX = '0x610062'

const noteValue = (canvas: ReturnType<typeof within>) => canvas.getByText('Note').nextElementSibling as HTMLElement

export const RemarkText: StoryObj = {
    ...detail(of(remarkCall(textHex(NOTE_TEXT)))),
    play: async ({canvas, canvasElement, userEvent}) => {
        const card = canvasElement.querySelector('[data-slot=card]')!
        const val = noteValue(canvas)
        const row = within(val)
        expect(val.querySelector('.divide-y')).toBeNull()
        await expect(row.getByText(/Invoice #2026-0815 payout/)).toBeVisible()
        await expect(row.getByText(/Q3 contributor settlement/)).toBeVisible()
        await expect(row.queryByRole('button', {name: 'View'})).toBeNull()
        await expect(row.queryByRole('button', {name: 'copy'})).toBeNull()
        expectFits(card)
        await userEvent.hover(canvas.getByLabelText('Message along with the extrinsic'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Message along with the extrinsic')
    },
}

export const RemarkEmpty: StoryObj = {
    ...detail(of(remarkCall('0x'))),
    play: async ({canvas}) => {
        await expect(canvas.queryByText('Note')).toBeNull()
    },
}

const batchWithRemarks = (height: number) => {
    const base = batchAll(height, {count: 1})
    const rootArgs = base.calls[0][2] as {calls: unknown[]}
    const remarks = [
        ['System.remark', '0x'],
        ['System.remark', textHex(AT_TEXT_LIMIT)],
        ['System.remark', textHex(OVER_TEXT_LIMIT)],
        ['System.remark_with_event', BINARY_64],
        ['System.remark', BINARY_65],
        ['System.remark', CONTROL_CHAR_HEX],
    ] as const
    return {
        ...base,
        calls: [
            [[], 'Utility.batch_all', {calls: [...rootArgs.calls, ...remarks.map(([name, remark]) => ({__kind: 'System', value: {__kind: name.split('.')[1], remark}}))]}],
            base.calls[1],
            ...remarks.map(([name, remark], i) => [[i + 1], name, {remark}]),
        ],
    }
}

export const RemarkInBatch: StoryObj = {
    ...detail(of(batchWithRemarks), {tab: 'calls', page: '2', msw: [http.get('*/api/bytes', () => HttpResponse.text(OVER_TEXT_LIMIT))]}),
    play: async ({canvas, canvasElement, userEvent}) => {
        const card = canvasElement.querySelector('[data-slot=card]')!
        const val = noteValue(canvas)
        const items = [...val.querySelectorAll<HTMLElement>('.divide-y > div')]
        expect(items).toHaveLength(5)

        const atLimit = within(items[0])
        await expect(atLimit.getByText(AT_TEXT_LIMIT)).toBeVisible()
        expect(atLimit.queryByText(/UTF-8 \(truncated\)/)).toBeNull()
        expect(atLimit.queryByRole('button', {name: 'View'})).toBeNull()

        const overLimit = within(items[1])
        await expect(overLimit.getByText('4,097 bytes · UTF-8 (truncated)')).toBeVisible()
        expect(items[1].textContent).toContain(`${'😀'.repeat(1024)}…`)
        expect(items[1].textContent).not.toContain('!')

        const binary64 = within(items[2])
        await expect(binary64.getByText(BINARY_64)).toBeVisible()
        await expect(binary64.getByRole('button', {name: 'copy'})).toBeVisible()
        expect(binary64.queryByRole('link', {name: 'download'})).toBeNull()

        const binary65 = within(items[3])
        await expect(binary65.getByText('0x01ab…abab')).toBeVisible()
        await expect(binary65.getByText('(65 bytes)')).toBeVisible()
        await expect(binary65.getByRole('link', {name: 'download'})).toHaveAttribute('href', expect.stringMatching(/^\/api\/bytes\?call=.+&hash=0x[0-9a-f]{64}$/))
        expect(items[3].textContent).not.toContain(BINARY_65)

        const controlHex = within(items[4])
        await expect(controlHex.getAllByText(CONTROL_CHAR_HEX)[0]).toBeVisible()
        await expect(controlHex.getByRole('button', {name: 'copy'})).toBeVisible()
        expect(controlHex.queryByRole('link', {name: 'download'})).toBeNull()

        expectFits(card)

        await userEvent.click(overLimit.getByRole('button', {name: 'View'}))
        const body = within(canvasElement.ownerDocument.body)
        const dialog = await body.findByRole('dialog')
        await waitFor(() => expect(dialog.textContent).toContain(OVER_TEXT_LIMIT))
        await userEvent.click(within(dialog).getByRole('button', {name: 'Close'}))
        await waitFor(() => expect(body.queryByRole('dialog')).toBeNull())
    },
}
