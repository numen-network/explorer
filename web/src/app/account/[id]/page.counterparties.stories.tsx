import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, userEvent, waitFor, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {accountTransfers, counterpartyPage, counterpartyRow, HOLDING, holdingRows, MAX_U128, ME, SUBJECT, SUBJECT_EVM, tokenTransferRows} from '../../../../../mock/fixtures/accounts.js'
import {acct, chainInfo, HEAD, identity, numn, person} from '../../../../../mock/fixtures.js'
import {evmAddress} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, columnTexts, expectFits, expectPagersFit, filterOptions, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, Spec, story, mapped, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Transfers | Counterparties', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const params = (href: string) => Object.fromEntries(new URL(href, 'http://x').searchParams)

// eleven accounts the subject moved NUMN with, by what it received from them,
// itself among them through a transfer to its own address
const NATIVE_PAIRS = counterpartyPage([
    counterpartyRow(person(0), {amountIn: numn(48_210.5), countIn: 214, amountOut: numn(1_250), countOut: 3, firstBlock: HEAD - 52_000}),
    counterpartyRow(person(1), {amountIn: numn(12_000), countIn: 6}),
    counterpartyRow(ME, {amountIn: numn(5_000), countIn: 1, amountOut: numn(5_000), countOut: 1, firstBlock: HEAD - 300, lastBlock: HEAD - 300}),
    counterpartyRow(person(3), {amountIn: numn(2_400.125), countIn: 9, amountOut: numn(310), countOut: 2}),
    counterpartyRow(person(4), {amountIn: numn(1_000), countIn: 1}),
    counterpartyRow(person(5), {amountIn: numn(18.75), countIn: 2}),
    counterpartyRow(person(6), {amountIn: numn(0.25), countIn: 1}),
    counterpartyRow(person(2), {amountOut: numn(9_999), countOut: 41}),
    counterpartyRow(person(7), {amountOut: numn(640), countOut: 5}),
    counterpartyRow(person(8), {amountOut: numn(12.5), countOut: 1}),
    counterpartyRow(person(9), {amountOut: numn(0.001), countOut: 1}),
])
const counterparties = (spec: Spec, searchParams: Record<string, string> = {}) => story({transfers: accountTransfers(3), ...spec}, {tab: 'counterparties', ...searchParams})
const ring = (root: HTMLElement, title: string) =>
    within(within(root).getByRole('list', {name: title}))
        .getAllByRole('listitem')
        .map(li => [...li.children].slice(1).map(c => c.textContent))
const shareSum = (lines: (string | null)[][]) => lines.reduce((n, l) => n + Math.round(parseFloat(l[2]!) * 100), 0)
// where each sortable heading leads, and whether its arrow marks it the column the list runs down
const counterpartySorts = (root: HTMLElement) =>
    within(root)
        .getAllByRole('columnheader')
        .flatMap(h => [...h.querySelectorAll('a')])
        .map(a => [a.textContent, new URL(a.getAttribute('href')!, 'http://x').searchParams.get('sort'), a.querySelector('.lucide-arrow-down') != null])

// no counterparties on this page or token leaves both ring cards and the table empty
export const Empty: StoryObj = {
    ...counterparties({counterparties: counterpartyPage([])}),
    play: async ({canvas}) => {
        expect(canvas.getByText('No counterparties yet.')).toBeVisible()
        expect(canvas.getAllByText('No transfers yet.')).toHaveLength(2)
        expect(canvas.queryByRole('list', {name: 'NUMN Transfer-in Accounts'})).toBeNull()
        expect(canvas.queryByRole('list', {name: 'NUMN Transfer-out Accounts'})).toBeNull()
    },
}

// one account sent to the subject and it sent nothing back
export const One: StoryObj = {
    ...counterparties({counterparties: counterpartyPage([counterpartyRow(person(1), {amountIn: numn(12_000), countIn: 6})])}),
    play: async ({canvas, canvasElement}) => {
        expect(ring(canvasElement, 'NUMN Transfer-in Accounts')).toEqual([['Orbit Labs', '12K NUMN', '100.00%']])
        expect(canvas.queryByRole('list', {name: 'NUMN Transfer-out Accounts'})).toBeNull()
        expect(canvas.getByText('No transfers yet.')).toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Transfer-out Volume')).toEqual(['0 NUMN'])
    },
}

// only outgoing transfers leaves the transfer-in ring empty while populating transfer-out
export const SendOnly: StoryObj = {
    ...counterparties({counterparties: counterpartyPage([counterpartyRow(person(1), {amountOut: numn(9_999), countOut: 41})])}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByRole('list', {name: 'NUMN Transfer-in Accounts'})).toBeNull()
        expect(canvas.getByText('No transfers yet.')).toBeInTheDocument()
        expect(ring(canvasElement, 'NUMN Transfer-out Accounts')).toEqual([['Orbit Labs', '9,999 NUMN', '100.00%']])
        expect(columnTexts(canvasElement, 'Transfer-in Volume')).toEqual(['0 NUMN'])
    },
}

// past five a side the smallest pool into Others, the default sort is in-volume, and TokenSelect stays hidden with no ERC20 tokens
export const Many: StoryObj = {
    ...counterparties({counterparties: NATIVE_PAIRS, counts: {pairs: 46}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.queryByRole('combobox', {name: 'Token'})).toBeNull()
        expect(counterpartySorts(canvasElement)).toEqual([
            ['Transfer-in Volume', null, true],
            ['Transfer-in Count', 'in-count', false],
            ['Transfer-out Volume', 'out-volume', false],
            ['Transfer-out Count', 'out-count', false],
        ])
        const inside = ring(canvasElement, 'NUMN Transfer-in Accounts')
        expect(inside.map(l => l[0])).toEqual(['Polaris Guild', 'Orbit Labs', 'self', 'Redshift', 'Others (3)'])
        expect(inside[4][1]).toBe('1,019 NUMN')
        expect(shareSum(inside)).toBe(10_000)
        const outside = ring(canvasElement, 'NUMN Transfer-out Accounts')
        expect(outside).toHaveLength(5)
        expect(shareSum(outside)).toBe(10_000)
        expect(columnTexts(canvasElement, '#')).toEqual(Array.from({length: 11}, (_, i) => String(i + 1)))
        expect(columnTexts(canvasElement, 'Account')[2]).toBe('self')
        expect(columnTexts(canvasElement, 'First')[2]).toBe(`#${(HEAD - 300).toLocaleString('en-US')}`)
    }),
}

// five a side, sending and receiving, all get a slice of their own
export const Five: StoryObj = {
    ...counterparties({counterparties: counterpartyPage([...NATIVE_PAIRS.rows.slice(0, 5), NATIVE_PAIRS.rows[7], NATIVE_PAIRS.rows[8]])}),
    play: async ({canvasElement}) => {
        const inside = ring(canvasElement, 'NUMN Transfer-in Accounts')
        expect(inside.map(l => l[0])).toEqual(['Polaris Guild', 'Orbit Labs', 'self', 'Redshift', 'Spamlord'])
        expect(shareSum(inside)).toBe(10_000)
        const outside = ring(canvasElement, 'NUMN Transfer-out Accounts')
        expect(outside.map(l => l[0]!.startsWith('Others'))).toEqual([false, false, false, false, false])
        expect(shareSum(outside)).toBe(10_000)
    },
}

// a second page counts on from where the first left off
export const Page2: StoryObj = {
    ...counterparties({counterparties: NATIVE_PAIRS, counts: {pairs: 46}}, {page: '2', size: '20'}),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, '#')[0]).toBe('21'),
}

const HOLDINGS = holdingRows(4)
const ORB_TOKEN = HOLDINGS[1].token
const WTMR_ID = HOLDING.token.id
const NAMELESS_ID = HOLDINGS[3].token.id
const ZERO = '0x0000000000000000000000000000000000000000'
const EOA = '0xacc96782e7336a38d066687f2bb6247fe854adad'

// non-default sort is carried into Pager hrefs and TokenSelect navigation
export const ByOutCount: StoryObj = {
    ...counterparties({account: mapped(), holdings: HOLDINGS, counterparties: NATIVE_PAIRS, counts: {pairs: 46}}, {sort: 'out-count'}),
    play: async ({canvas, canvasElement}) => {
        expect(counterpartySorts(canvasElement).map(h => [h[0], h[2]])).toEqual([
            ['Transfer-in Volume', false],
            ['Transfer-in Count', false],
            ['Transfer-out Volume', false],
            ['Transfer-out Count', true],
        ])
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.length).toBeGreaterThan(0)
        for (const h of hrefs) expect(params(h)).toMatchObject({tab: 'counterparties', sort: 'out-count'})
        await userEvent.click(canvas.getByRole('combobox', {name: 'Token'}))
        const list = await within(document.body).findByRole('listbox')
        await userEvent.click(within(list).getByRole('option', {name: /WTMR/}))
        await waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull())
        expect(getRouter().push).toHaveBeenCalledWith(`/account/${SUBJECT_ADDR}?tab=counterparties&token=${WTMR_ID}&sort=out-count`, {scroll: false})
    },
}

const TOKEN_PAIRS = counterpartyPage([
    counterpartyRow(ZERO, {amountIn: numn(255_016.4), countIn: 12, amountOut: numn(2), countOut: 2}),
    counterpartyRow(SUBJECT_EVM, {amountIn: numn(100), countIn: 2, amountOut: numn(100), countOut: 2}),
    counterpartyRow(ORB_TOKEN.id, {amountOut: numn(25), countOut: 1}),
    counterpartyRow(EOA, {amountOut: numn(1), countOut: 1}),
])

// a contract token's counterparties cover Zero Address, self, labeled contracts/tokens, and plain EOAs, keeping token on sort and pager links
export const Token: StoryObj = {
    ...counterparties(
        {account: mapped(), holdings: HOLDINGS, counterparties: TOKEN_PAIRS, labelTokens: [ORB_TOKEN], contracts: [ORB_TOKEN.id], counts: {pairs: 46}},
        {token: WTMR_ID}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(ring(canvasElement, 'WTMR Transfer-in Accounts')).toEqual([
            ['Zero Address', '≈255.01K WTMR', '99.97%'],
            ['self', '100 WTMR', '0.03%'],
        ])
        expect(columnTexts(canvasElement, 'Account')).toEqual(['Zero Address', 'self', 'SC ORB', '0xacc9…adad'])
        expect(columnTexts(canvasElement, 'Transfer-in Volume')).toEqual(['≈255.01K WTMR', '100 WTMR', '0 WTMR', '0 WTMR'])
        for (const a of within(canvasElement).getAllByRole('columnheader').flatMap(h => [...h.querySelectorAll('a')])) {
            expect(params(a.getAttribute('href')!).token).toBe(WTMR_ID)
        }
        for (const h of pagerHrefs(canvasElement)) expect(params(h)).toMatchObject({tab: 'counterparties', token: WTMR_ID})
    }),
}

// a selected token with no symbol or decimals falls back to its short hash and 0-decimal formatting
export const NamelessToken: StoryObj = {
    ...counterparties(
        {
            account: mapped(),
            holdings: HOLDINGS,
            counterparties: counterpartyPage([counterpartyRow(ZERO, {amountIn: '42', countIn: 2, amountOut: '7', countOut: 1})]),
        },
        {token: NAMELESS_ID}
    ),
    play: async ({canvasElement}) => {
        expect(ring(canvasElement, '0xe2e2…e2e2 Transfer-in Accounts')).toEqual([['Zero Address', '42 0xe2e2…e2e2', '100.00%']])
        expect(ring(canvasElement, '0xe2e2…e2e2 Transfer-out Accounts')).toEqual([['Zero Address', '7 0xe2e2…e2e2', '100.00%']])
        expect(columnTexts(canvasElement, 'Transfer-in Volume')).toEqual(['42 0xe2e2…e2e2'])
        expect(columnTexts(canvasElement, 'Transfer-out Volume')).toEqual(['7 0xe2e2…e2e2'])
    },
}

// zero-value transfers leave count > 0 with total === 0n, showing '—' shares instead of 0.00%
const ZERO_PEER = evmAddress(55)
export const ZeroVolumeCounterparties: StoryObj = {
    ...counterparties(
        {
            account: mapped(),
            holdings: [HOLDING],
            counterparties: counterpartyPage([
                counterpartyRow(ZERO, {amountIn: '0', countIn: 3, amountOut: '0', countOut: 2}),
                counterpartyRow(ZERO_PEER, {amountIn: '0', countIn: 1}),
            ]),
        },
        {token: WTMR_ID}
    ),
    play: async ({canvasElement}) => {
        expect(ring(canvasElement, 'WTMR Transfer-in Accounts')).toEqual([
            ['Zero Address', '0 WTMR', '—'],
            [shortHash(ZERO_PEER), '0 WTMR', '—'],
        ])
        expect(ring(canvasElement, 'WTMR Transfer-out Accounts')).toEqual([['Zero Address', '0 WTMR', '—']])
    },
}

// the picker leads with NUMN, then the tokens in the order the holder rows come back, each contract by its address too
export const TokenOptions: StoryObj = {
    ...counterparties({account: mapped(), holdings: HOLDINGS, counterparties: NATIVE_PAIRS}),
    play: async ({canvasElement}) =>
        expect(await filterOptions(canvasElement, 'Token')).toEqual(['[NUMN]', 'LONGNAME 0xe3e3…e3e3', 'ORB 0xe1e1…e1e1', 'WTMR 0xa179…a2e9', '0xe2e2…e2e2']),
}

// an unknown ?token= falls back to native NUMN when the account has native transfers
export const UnknownTokenFallback: StoryObj = {
    ...counterparties({account: mapped(), holdings: HOLDINGS, counterparties: NATIVE_PAIRS}, {token: '0xdeadbeef00000000000000000000000000000000'}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('combobox', {name: 'Token'})).toHaveTextContent(/^NUMN$/)
        expect(within(canvasElement).getByRole('list', {name: 'NUMN Transfer-in Accounts'})).toBeInTheDocument()
        for (const h of pagerHrefs(canvasElement)) expect(params(h).token).toBeUndefined()
    },
}

// an account that never moved NUMN opens on its first token, and NUMN is no pick
export const OpensOnFirstToken: StoryObj = {
    ...counterparties({account: mapped(), transfers: [], tokenTransfers: tokenTransferRows(2), holdings: [HOLDING], counterparties: TOKEN_PAIRS}),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Token')).toEqual(['[WTMR 0xa179…a2e9]'])
        expect(within(canvasElement).getByRole('combobox', {name: 'Token'})).toHaveTextContent(/^WTMR0xa179…a2e9$/)
        expect(within(canvasElement).getByRole('list', {name: 'WTMR Transfer-in Accounts'})).toBeInTheDocument()
    },
}

// 32-char display names and u128 max amounts keep the ring legends and tooltips inside their cards at 320px
const BIG = BigInt(MAX_U128)
const WIDEST_PEER = acct(90, identity('W'.repeat(32), {judgements: ['KnownGood']}))
const EXTREME_PAIRS = counterpartyPage([
    counterpartyRow(WIDEST_PEER, {amountIn: MAX_U128, countIn: 9_999, amountOut: MAX_U128, countOut: 8_888}),
    counterpartyRow(person(0), {amountIn: String(BIG / 2n), countIn: 500, amountOut: String(BIG / 2n), countOut: 400}),
    counterpartyRow(ME, {amountIn: String(BIG / 4n), countIn: 100, amountOut: String(BIG / 4n), countOut: 100}),
    counterpartyRow(person(1), {amountIn: String(BIG / 8n), countIn: 50, amountOut: String(BIG / 8n), countOut: 50}),
    counterpartyRow(person(3), {amountIn: String(BIG / 16n), countIn: 25, amountOut: String(BIG / 16n), countOut: 25}),
    counterpartyRow(person(4), {amountIn: String(BIG / 16n), countIn: 10, amountOut: String(BIG / 16n), countOut: 10}),
])

export const ExtremesAndLongNames: StoryObj = {
    ...counterparties({counterparties: EXTREME_PAIRS}),
    play: all(cardsFit, tooltipsInView, async ({canvasElement}) => {
        const insideList = within(canvasElement).getByRole('list', {name: 'NUMN Transfer-in Accounts'})
        const outsideList = within(canvasElement).getByRole('list', {name: 'NUMN Transfer-out Accounts'})
        expectFits(insideList, outsideList)
        expect(shareSum(ring(canvasElement, 'NUMN Transfer-in Accounts'))).toBe(10_000)
        expect(shareSum(ring(canvasElement, 'NUMN Transfer-out Accounts'))).toBe(10_000)
    }),
}

// an unrecognised sort query falls back to default Transfer-in Volume
export const InvalidSortFallback: StoryObj = {
    ...counterparties({counterparties: NATIVE_PAIRS, counts: {pairs: 46}}, {sort: 'bogus'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(counterpartySorts(canvasElement)).toEqual([
            ['Transfer-in Volume', null, true],
            ['Transfer-in Count', 'in-count', false],
            ['Transfer-out Volume', 'out-volume', false],
            ['Transfer-out Count', 'out-count', false],
        ])
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...counterparties({counterparties: counterpartyPage([]), counts: {pairs: 46}}, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No counterparties yet.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}
