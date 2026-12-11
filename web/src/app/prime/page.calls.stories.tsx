import type {StoryObj} from '@storybook/nextjs-vite'
import {hexToBytes} from '@noble/hashes/utils.js'
import {expect, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {shortHash} from '@/lib/format'
import {blake2_256} from '@/lib/hash'
import {ss58Encode} from '@/lib/ss58'
import {acct, chainInfo, HEAD, identity, PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectAddressForm, expectPagersFit, expectTimesFit, filterOptions} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import PrimePage from './page'
import {EXTRA_PRIME, keyChangeEvent, lookupId, OLD_PRIME, PRIME_KEY, primeCall, primeStory, SINCE_BLOCK, SINCE_ISO, utf8Hex, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Prime/Calls', ...pageMeta(PrimePage), decorators: [wellKnown]}

const PRIME_ADDR = ss58Encode(PRIME_KEY.id, chainInfo.ss58)
const PRIME_SHORT = shortAddr(PRIME_ADDR)
const OLD_PRIME_SHORT = shortAddr(ss58Encode(OLD_PRIME.id, chainInfo.ss58))
const EXTRA_PRIME_SHORT = shortAddr(ss58Encode(EXTRA_PRIME.id, chainInfo.ss58))

const RUNTIME_UPGRADE_ORIGIN = {__kind: 'Origins', value: {__kind: 'RuntimeUpgrade'}}
const SMALL_SPENDER_ORIGIN = {__kind: 'Origins', value: {__kind: 'SmallSpender'}}
const INLINE_REMARK = {__kind: 'Inline', value: '0x00000468'}
const AFTER_10 = {__kind: 'After', value: 10}
const WASM_SAMPLE = '0x0061736d01000000' + 'ab'.repeat(24)
const WASM_HASH_SHORT = shortHash(blake2_256(hexToBytes(WASM_SAMPLE.slice(2))))

const EVERY_CALL = [
    primeCall({
        height: HEAD - 100,
        address: [1],
        pallet: 'Referenda',
        method: 'submit',
        args: {proposalOrigin: RUNTIME_UPGRADE_ORIGIN, proposal: INLINE_REMARK, enactmentMoment: AFTER_10},
        wrapper: {pallet: 'Utility', method: 'batch_all'},
        events: [{pallet: 'Referenda', method: 'Submitted', args: {index: 10}}],
    }),
    primeCall({
        height: HEAD - 200,
        pallet: 'Referenda',
        method: 'cancel',
        args: {index: 2},
    }),
    primeCall({
        height: HEAD - 300,
        pallet: 'Referenda',
        method: 'kill',
        args: {index: 3},
    }),
    primeCall({
        height: HEAD - 400,
        pallet: 'Validator',
        method: 'set_stake_exempt',
        args: {who: PEOPLE[0].id, exempt: true},
    }),
    primeCall({
        height: HEAD - 500,
        pallet: 'Validator',
        method: 'set_stake_exempt',
        args: {who: PEOPLE[1].id, exempt: false},
    }),
    primeCall({
        height: HEAD - 600,
        pallet: 'Treasury',
        method: 'void_spend',
        args: {index: 2},
    }),
    primeCall({
        height: HEAD - 700,
        pallet: 'Treasury',
        method: 'remove_approval',
        args: {proposalId: 0},
    }),
    primeCall({
        height: HEAD - 800,
        pallet: 'Bounties',
        method: 'close_bounty',
        args: {bountyId: 0},
    }),
    primeCall({
        height: HEAD - 900,
        pallet: 'ChildBounties',
        method: 'unassign_curator',
        args: {parentBountyId: 0, childBountyId: 2},
    }),
    primeCall({
        height: HEAD - 1_000,
        pallet: 'Identity',
        method: 'add_registrar',
        args: {account: lookupId(PEOPLE[1])},
        events: [{pallet: 'Identity', method: 'RegistrarAdded', args: {registrarIndex: 0}}],
    }),
    primeCall({
        height: HEAD - 1_100,
        pallet: 'Identity',
        method: 'remove_registrar',
        args: {index: 1},
    }),
    primeCall({
        height: HEAD - 1_200,
        pallet: 'Identity',
        method: 'add_username_authority',
        args: {authority: lookupId(PEOPLE[5]), suffix: utf8Hex('numen'), allocation: 100},
    }),
    primeCall({
        height: HEAD - 1_300,
        pallet: 'Identity',
        method: 'kill_username',
        args: {username: utf8Hex('alice.numen')},
    }),
    primeCall({
        height: HEAD - 1_400,
        pallet: 'Identity',
        method: 'kill_identity',
        args: {target: lookupId(PEOPLE[4])},
        success: false,
    }),
    primeCall({
        height: HEAD - 1_500,
        address: [0],
        pallet: 'Prime',
        method: 'upgrade',
        args: {code: WASM_SAMPLE},
        wrapper: {pallet: 'Utility', method: 'batch_all'},
        success: null,
    }),
    primeCall({
        height: SINCE_BLOCK,
        address: [0],
        pallet: 'Prime',
        method: 'set_key',
        args: {new: PRIME_KEY.id},
        origin: OLD_PRIME,
        signer: PEOPLE[0],
        wrapper: {pallet: 'Multisig', method: 'as_multi'},
    }),
    primeCall({
        height: 4_346,
        pallet: 'Prime',
        method: 'remove_registrar',
        args: {index: 1},
        origin: OLD_PRIME,
        specVersion: 100,
    }),
]

const MANY_CALLS = Array.from({length: 30}, (_, i) =>
    primeCall({
        height: HEAD - 100 - i * 20,
        pallet: 'Referenda',
        method: i % 2 === 0 ? 'cancel' : 'kill',
        args: {index: i % 12},
    })
)

export const Empty: StoryObj = {
    ...primeStory({calls: []}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const overview = canvasElement.querySelector<HTMLElement>('[data-slot=prime-overview]')!
        expect(overview).toHaveTextContent('Numen Prime Council')
        expect(overview).toHaveTextContent(PRIME_ADDR.slice(0, 10))
        expect(overview).not.toHaveTextContent('🔑')
        expect(overview.querySelector('svg[viewBox="0 0 56 56"]')).toBeNull()
        expect(overview).toHaveTextContent('#412,800')
        await expect(canvas.getByText('No calls yet.')).toBeVisible()
        expect(within(canvasElement).queryByRole('combobox', {name: 'Pallet'})).toBeNull()
    }),
}

export const NoPrimeKey: StoryObj = {
    ...primeStory({prime: null, calls: [], keyChanges: []}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const overview = canvasElement.querySelector<HTMLElement>('[data-slot=prime-overview]')!
        expect(overview).toHaveTextContent('Prime key—')
        expect(overview).toHaveTextContent('Since—')
        expect(overview).toHaveTextContent('Calls0')
        expect(overview).toHaveTextContent('Key changes0')
        await expect(canvas.getByText('No calls yet.')).toBeVisible()
    }),
}

export const GenesisHolder: StoryObj = {
    ...primeStory({
        prime: {since: 0, account: OLD_PRIME},
        keyChanges: [],
        calls: [primeCall({height: 4_346, pallet: 'Referenda', method: 'cancel', args: {index: 2}, origin: OLD_PRIME})],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const overview = canvasElement.querySelector<HTMLElement>('[data-slot=prime-overview]')!
        expect(overview).toHaveTextContent('#0')
        expect(overview).toHaveTextContent('Calls1')
        expect(overview).toHaveTextContent('Key changes0')
        expect(columnTexts(canvasElement, 'Signer')).toEqual([OLD_PRIME_SHORT])
    }),
}

export const One: StoryObj = {
    ...primeStory({calls: [EVERY_CALL[3]]}),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Call')).toEqual(['Validator.set_stake_exempt'])
        expect(columnTexts(canvasElement, 'Target')).toEqual(['Polaris GuildExemption granted'])
        expect(columnTexts(canvasElement, 'Signer')).toEqual([PRIME_SHORT])
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Success'])
    }),
}

export const ExpandedRow: StoryObj = {
    ...primeStory({calls: [EVERY_CALL[3]]}),
    play: all(async ({canvas, canvasElement, userEvent}) => {
        const expand = canvas.getByRole('button', {name: 'expand'})
        expect(expand).toHaveAttribute('aria-expanded', 'false')
        await userEvent.click(expand)
        expect(expand).toHaveAttribute('aria-expanded', 'true')
        const expandedRow = canvasElement.querySelectorAll('tbody tr')[1] as HTMLElement
        await expect(within(expandedRow).getByText('who', {exact: true})).toBeVisible()
        await expect(within(expandedRow).getByText('Polaris Guild')).toBeVisible()
        await expect(within(expandedRow).getByText('exempt', {exact: true})).toBeVisible()
        await expect(within(expandedRow).getByText('true', {exact: true})).toBeVisible()
    }, cardsFit),
}

export const EveryCallKind: StoryObj = {
    ...primeStory({calls: EVERY_CALL}),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Call')).toEqual([
            'Referenda.submitin Utility.batch_all',
            'Referenda.cancel',
            'Referenda.kill',
            'Validator.set_stake_exempt',
            'Validator.set_stake_exempt',
            'Treasury.void_spend',
            'Treasury.remove_approval',
            'Bounties.close_bounty',
            'ChildBounties.unassign_curator',
            'Identity.add_registrar',
            'Identity.remove_registrar',
            'Identity.add_username_authority',
            'Identity.kill_username',
            'Identity.kill_identity',
            'Prime.upgradein Utility.batch_all',
            'Prime.set_keyin Multisig.as_multi',
            'Prime.remove_registrar',
        ])
        expect(columnTexts(canvasElement, 'Target')).toEqual([
            '#10 · Approved early after eight days waiting for its decision deposit',
            '#2 · Cancelled non-spend proposal with both deposits refunded',
            '#3',
            'Polaris GuildExemption granted',
            'Orbit LabsExemption revoked',
            '#2 · Approved early after eight days waiting for its decision deposit',
            '#0',
            '#0 · Audit the PoScan verifier and publish the report',
            '#0-2 · Audit the PoScan verifier and publish the report',
            '#0Orbit Labs',
            '#1Retired',
            'Nova Fund.numen',
            'alice.numen',
            'Spamlord',
            WASM_HASH_SHORT,
            PRIME_SHORT,
            '#1Retired',
        ])
        expect(columnTexts(canvasElement, 'Signer').slice(-2)).toEqual(['Polaris Guild', OLD_PRIME_SHORT])
        expect(columnTexts(canvasElement, 'Result').slice(-4)).toEqual(['Failed', 'Not applied', 'Success', 'Success'])
        expect(canvasElement.querySelector('table')).not.toHaveTextContent('🔑')
        expect(canvasElement.querySelector('table svg[viewBox="0 0 56 56"]')).toBeNull()
    }),
}

const TARGET_EDGE_CALLS = [
    primeCall({
        height: HEAD - 100,
        pallet: 'Referenda',
        method: 'submit',
        args: {proposalOrigin: RUNTIME_UPGRADE_ORIGIN, proposal: INLINE_REMARK, enactmentMoment: AFTER_10},
        success: false,
        events: [],
    }),
    primeCall({
        height: HEAD - 200,
        pallet: 'Identity',
        method: 'add_registrar',
        args: {account: lookupId(PEOPLE[3])},
        success: false,
        events: [],
    }),
    primeCall({
        height: HEAD - 300,
        pallet: 'Identity',
        method: 'remove_username_authority',
        args: {authority: lookupId(PEOPLE[5]), suffix: '0x'},
    }),
    primeCall({
        height: HEAD - 400,
        pallet: 'Treasury',
        method: 'void_spend',
        args: {index: 3},
    }),
]

export const TargetEdgeCases: StoryObj = {
    ...primeStory({calls: TARGET_EDGE_CALLS}),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Call')).toEqual([
            'Referenda.submit',
            'Identity.add_registrar',
            'Identity.remove_username_authority',
            'Treasury.void_spend',
        ])
        expect(columnTexts(canvasElement, 'Target')).toEqual(['—', 'Redshift', 'Nova Fund', '#3 · Referendum #3'])
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Failed', 'Failed', 'Success', 'Success'])
        const spendRow = canvasElement.querySelectorAll('tbody tr')[3] as HTMLElement
        expect(within(spendRow).getByRole('link', {name: 'Referendum #3'})).toHaveAttribute('href', '/referendum/3')
    }),
}

// calls outside each holder's tenure, referendum enactments, curator calls and non-RuntimeUpgrade submissions stay out
export const TenureAndOriginBoundaries: StoryObj = {
    ...primeStory({
        prime: {since: SINCE_BLOCK, account: PRIME_KEY},
        keyChanges: [
            keyChangeEvent(SINCE_BLOCK, 4, EXTRA_PRIME, PRIME_KEY),
            keyChangeEvent(200_000, 2, OLD_PRIME, EXTRA_PRIME),
        ],
        calls: [
            // new Prime at handover block -> included
            primeCall({height: SINCE_BLOCK, extIndex: 2, pallet: 'Referenda', method: 'cancel', args: {index: 9}, origin: PRIME_KEY}),
            // new Prime one block before handover -> excluded
            primeCall({height: SINCE_BLOCK - 1, pallet: 'Referenda', method: 'cancel', args: {index: 8}, origin: PRIME_KEY}),
            // middle Prime one block after handing key away -> excluded
            primeCall({height: SINCE_BLOCK + 1, pallet: 'Referenda', method: 'cancel', args: {index: 7}, origin: EXTRA_PRIME}),
            // middle Prime at handover block -> included
            primeCall({height: SINCE_BLOCK, extIndex: 1, pallet: 'Prime', method: 'set_key', args: {new: PRIME_KEY.id}, origin: EXTRA_PRIME}),
            // middle Prime at start of tenure -> included
            primeCall({height: 200_000, extIndex: 2, pallet: 'Referenda', method: 'kill', args: {index: 5}, origin: EXTRA_PRIME}),
            // middle Prime one block before tenure -> excluded
            primeCall({height: 199_999, pallet: 'Referenda', method: 'kill', args: {index: 4}, origin: EXTRA_PRIME}),
            // initial Prime one block after handing key away -> excluded
            primeCall({height: 200_001, pallet: 'Referenda', method: 'cancel', args: {index: 3}, origin: OLD_PRIME}),
            // initial Prime at handover block -> included
            primeCall({height: 200_000, extIndex: 1, pallet: 'Prime', method: 'set_key', args: {new: EXTRA_PRIME.id}, origin: OLD_PRIME}),
            // referendum enactment with null origin -> excluded
            primeCall({height: 600_000, pallet: 'Prime', method: 'upgrade', args: {code: WASM_SAMPLE}, origin: null, signer: null}),
            // ordinary curator calling unassign_curator -> excluded
            primeCall({height: 610_000, pallet: 'Bounties', method: 'unassign_curator', args: {bountyId: 0}, origin: PEOPLE[3]}),
            // Prime submitting an ordinary SmallSpender referendum -> excluded
            primeCall({
                height: 620_000,
                pallet: 'Referenda',
                method: 'submit',
                args: {proposalOrigin: SMALL_SPENDER_ORIGIN, proposal: INLINE_REMARK, enactmentMoment: AFTER_10},
                origin: PRIME_KEY,
            }),
        ],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const overview = canvasElement.querySelector<HTMLElement>('[data-slot=prime-overview]')!
        expect(overview).toHaveTextContent('Calls4')
        expect(overview).toHaveTextContent('Key changes2')
        expect(columnTexts(canvasElement, 'Call')).toEqual(['Referenda.cancel', 'Prime.set_key', 'Referenda.kill', 'Prime.set_key'])
        expect(columnTexts(canvasElement, 'Signer')).toEqual([PRIME_SHORT, EXTRA_PRIME_SHORT, EXTRA_PRIME_SHORT, OLD_PRIME_SHORT])
    }),
}

export const PalletFilter: StoryObj = {
    ...primeStory({calls: EVERY_CALL, searchParams: {pallet: 'Identity'}}),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(await filterOptions(canvasElement, 'Pallet')).toEqual([
            'All 17',
            'Prime 3',
            'Referenda 3',
            'Validator 2',
            'Treasury 2',
            'Bounties 1',
            'ChildBounties 1',
            '[Identity 5]',
        ])
        expect(columnTexts(canvasElement, 'Call')).toEqual([
            'Identity.add_registrar',
            'Identity.remove_registrar',
            'Identity.add_username_authority',
            'Identity.kill_username',
            'Identity.kill_identity',
        ])
    }),
}

export const PalletFilterEmpty: StoryObj = {
    ...primeStory({calls: [EVERY_CALL[0]], searchParams: {pallet: 'Validator'}}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('No matching calls.')).toBeVisible()
    }),
}

export const Many: StoryObj = {
    ...primeStory({calls: MANY_CALLS}),
    play: all(cardsFit, async ({canvasElement}) => expectPagersFit(canvasElement)),
}

export const LastPage: StoryObj = {
    ...primeStory({calls: MANY_CALLS, searchParams: {page: lastPage(MANY_CALLS.length)}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...primeStory({calls: MANY_CALLS, searchParams: {page: '99'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No calls yet.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const InvalidPalletFallback: StoryObj = {
    ...primeStory({calls: EVERY_CALL, searchParams: {pallet: 'Bogus'}}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect((await filterOptions(canvasElement, 'Pallet'))?.[0]).toBe('[All 17]')
        expect(columnTexts(canvasElement, 'Call')).toHaveLength(17)
    }),
}

const EXTREME_PRIME = acct(95, identity('PrimeCouncilSuperLongUnbreakableDisplayNameWithoutSpaces'))

export const Extremes: StoryObj = {
    ...primeStory({
        prime: {since: 987_654_321, account: EXTREME_PRIME},
        calls: [primeCall({height: 987_654_322, pallet: 'Referenda', method: 'cancel', args: {index: 99}, origin: EXTREME_PRIME, timestamp: SINCE_ISO})],
        keyChanges: [keyChangeEvent(987_654_321, 4, OLD_PRIME, EXTREME_PRIME, 1, SINCE_ISO)],
        callCount: 1_234_567,
        keyChangeCount: 99_999,
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const overview = canvasElement.querySelector<HTMLElement>('[data-slot=prime-overview]')!
        expect(overview).toHaveTextContent('PrimeCouncilSuperLongUnbreakableDisplayNameWithoutSpaces')
        expect(overview).toHaveTextContent('#987,654,321')
        expect(overview).toHaveTextContent('Calls1,234,567')
        expect(overview).toHaveTextContent('Key changes99,999')
        expectAddressForm(overview)
        expectTimesFit(overview)
        expectPagersFit(canvasElement)
    }),
}
