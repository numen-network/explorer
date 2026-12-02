import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {chainInfo, person, squidId} from '../../../../../mock/fixtures.js'
import {batchInterrupted, evmTransact, failedTransfer, failedVoteRemoval, mined, pick, signedCall, timestampSet, tipped, transfer} from '../../../../../mock/fixtures/blocks.js'
import {all, expectAddressForm, expectDotsBetweenFacts, expectFits, expectNamedNavs, expectNoHangingDots, expectTimesFit} from '../../../../.storybook/fit'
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

export const Unsigned: StoryObj = {
    ...detail(pick(mined(H, [timestampSet]), 0)),
    play: async ({canvas, userEvent}) => {
        const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
        await expect(canvas.queryByRole('navigation', {name: 'Signer extrinsics'})).toBeNull()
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
    play: all(evmBase.play!, async ({canvas}) => {
        const cls = canvas.getByText('Class').nextElementSibling as HTMLElement
        await expect(canvas.queryByRole('navigation', {name: 'Signer extrinsics'})).toBeNull()
        await expect(cls).toHaveTextContent(/^Normal$/)
    }),
}

// the miner pays for its own batch, so the refund for the items that never ran
// lands on the account its fee share and the tip go to
export const SignedByMiner = feesAddUp((height: number) => batchInterrupted(height, {from: person(height), tip: 5_000_000_000_000_003n, refund: 1_393_089_283_907_427n}))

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

export const ExtremeFeeAndTip = feesAddUp(whale)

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

export const EarliestBySigner: StoryObj = {
    ...detail(of(transfer), {next: squidId(H + 3, 1)}),
    play: async ({canvas, userEvent}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Signer extrinsics'}))
        const prev = nav.getByRole('link', {name: 'No previous extrinsic found by signer'})
        const next = nav.getByRole('link', {name: 'View next extrinsic by signer'})
        await expect(prev).toHaveAttribute('aria-disabled', 'true')
        await expect(prev).not.toHaveAttribute('href')
        await expect(next).toHaveAttribute('href', `/extrinsic/${H + 3}-1`)
        await userEvent.hover(prev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No previous extrinsic found by signer')
    },
}

export const LatestBySigner: StoryObj = {
    ...detail(of(transfer), {prev: squidId(H - 5, 2)}),
    play: async ({canvas, userEvent}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Signer extrinsics'}))
        const prev = nav.getByRole('link', {name: 'View previous extrinsic by signer'})
        const next = nav.getByRole('link', {name: 'No new extrinsic found by signer'})
        await expect(prev).toHaveAttribute('href', `/extrinsic/${H - 5}-2`)
        await expect(next).toHaveAttribute('aria-disabled', 'true')
        await expect(next).not.toHaveAttribute('href')
        await userEvent.hover(next)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No new extrinsic found by signer')
    },
}
