import {encode} from '@subsquid/ss58'
import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, waitFor, within} from 'storybook/test'
import {fmtInt} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {block, chainInfo, GENESIS_HASH, HEAD, hex, numn, person} from '../../../../mock/fixtures.js'
import {batchAll, busy, failedReferendumSubmission, failedTransfer, failedVoteRemoval, heartbeat, mined, referendumSubmission, signedCall, timestampSet, transfer} from '../../../../mock/fixtures/blocks.js'
import {all, cardsFit, columnTexts, expectPagersFit, filterOptions} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import ExtrinsicsPage from './page'

export default {title: 'Pages/Extrinsics/List', ...pageMeta(ExtrinsicsPage)}

type Mined = ReturnType<typeof mined>
type Row = Mined['extrinsics'][number]
type Call = Mined['calls'][number]
type Kind = [id: string, ok: number, failed: number, unapplied?: number]
type Where = {
    pallet_eq?: string
    method_eq?: string
    success_eq?: boolean
    success_isNull?: boolean
    blockHeight_gte?: number
    blockHeight_lte?: number
    signer?: {id_eq?: string}
    extrinsic?: {signerId_eq?: string}
}

const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

// the calls the chain has run, how often each succeeded and how often it failed
const KINDS: Kind[] = [
    ['Balances.transfer_all', 2, 0],
    ['Balances.transfer_allow_death', 14, 0],
    ['Balances.transfer_keep_alive', 565, 12],
    ['ConvictionVoting.remove_vote', 4, 1],
    ['ConvictionVoting.vote', 24, 0],
    ['Ethereum.transact', 74, 0],
    ['Identity.add_registrar', 1, 0],
    ['Identity.provide_judgement', 2, 0],
    ['Identity.request_judgement', 1, 0],
    ['Identity.set_fee', 1, 0],
    ['Identity.set_identity', 6, 0],
    ['Identity.set_subs', 1, 0],
    ['ImOnline.heartbeat', 67_210, 0],
    ['Proxy.proxy', 3, 0],
    ['Referenda.place_decision_deposit', 2, 0],
    ['Timestamp.set', HEAD, 0],
    ['Utility.batch', 1, 0],
    ['Utility.batch_all', 5_440, 0],
    ['Vesting.vest', 11, 0],
]

const SUCCESS_TOTAL = KINDS.reduce((n, [, ok]) => n + ok, 0)

const callKindRows = (kinds: Kind[]) => {
    const byId = new Map<string, Kind>()
    for (const [id] of KINDS) byId.set(id, [id, 0, 0, 0])
    for (const k of kinds) byId.set(k[0], k)
    return [...byId.values()].map(([id, ok, failed, unapplied = 0]) => {
        const total = ok + failed + unapplied
        return {
            id,
            pallet: id.split('.')[0],
            method: id.split('.')[1],
            total,
            rootTotal: total,
            successTotal: ok,
            failedTotal: failed,
            unappliedTotal: unapplied,
            rootSuccessTotal: ok,
            rootFailedTotal: failed,
            rootUnappliedTotal: unapplied,
        }
    })
}
const callKinds = callKindRows(KINDS)

const matches = (id: string, where?: Where) => (!where?.pallet_eq || id.startsWith(where.pallet_eq + '.')) && (!where?.method_eq || id.endsWith('.' + where.method_eq))
const outcome = ([, ok, failed, unapplied = 0]: Kind, where?: Where) =>
    where?.success_isNull ? unapplied : where?.success_eq === undefined ? ok + failed + unapplied : where.success_eq ? ok : failed

// the page asks for its total and for one call total per pallet, each under the filters in the url
const counting =
    (kinds: Kind[]) =>
    ({where}: {where?: Where}) => ({totalCount: kinds.filter(([id]) => matches(id, where)).reduce((n, k) => n + outcome(k, where), 0)})

const take = (blocks: Mined[], keep: (x: Row) => boolean = () => true) => blocks.flatMap(b => b.extrinsics).filter(keep).slice(0, 20)

// a pallet filter lists calls, each carrying the extrinsic it belongs to
const hits = (blocks: Mined[], keep: (c: Call) => boolean) =>
    blocks
        .flatMap(b => b.calls.map((c: Call) => ({...c, extrinsic: b.extrinsics.find((x: Row) => c.id === x.id || c.id.startsWith(`${x.id}-`))})))
        .filter(keep)
        .slice(0, 20)

// the unfiltered list reads the root calls, one for each extrinsic
const roots = (rows: Row[]) => rows.map((x: Row) => ({id: x.id, address: [], pallet: x.pallet, method: x.method, success: x.success, block: x.block, extrinsic: x, referendum: null}))

const list = (extrinsics: Row[], searchParams: Record<string, string> = {}, kinds = KINDS, calls: unknown[] = roots(extrinsics)) =>
    pageStory({callKinds: callKindRows(kinds), extrinsics, calls, extrinsicsConnection: counting(kinds), callsConnection: counting(kinds)}, {searchParams})

const RECENT = [
    mined(HEAD, [timestampSet, transfer]),
    mined(HEAD - 1, [timestampSet]),
    busy(HEAD - 2),
    mined(HEAD - 3, [timestampSet, heartbeat]),
    mined(HEAD - 4, [timestampSet, batchAll]),
    mined(HEAD - 5, [timestampSet]),
    mined(HEAD - 6, [timestampSet, failedVoteRemoval]),
    mined(HEAD - 7, [timestampSet, transfer]),
]

const TRANSFERS = Array.from({length: 20}, (_, i) => mined(HEAD - i * 37, [timestampSet, (height: number) => transfer(height, {from: person(i), to: person(i + 3)})]))
const isTransfer = (c: Call) => c.pallet === 'Balances'

const FAILURES = [mined(HEAD - 900, [timestampSet, failedVoteRemoval]), ...Array.from({length: 12}, (_, i) => mined(HEAD - 4_211 * (i + 1), [timestampSet, failedTransfer]))]

const ME = person(0)
const ME_ADDR = ss58Encode(ME.id, chainInfo.ss58)
const MY_BLOCKS = [
    ...Array.from({length: 6}, (_, i) => mined(HEAD - 15 - i * 2_903, [timestampSet, (height: number) => transfer(height, {from: ME})])),
    ...[0, 1].map(i => mined(HEAD - 40_000 - i * 9_000, [timestampSet, (height: number) => batchAll(height, {from: ME})])),
    mined(HEAD - 812_003, [timestampSet, (height: number) => signedCall(height, 'Identity.set_identity', {info: {display: {__kind: 'Raw13', value: hex('Polaris Guild')}}}, {from: ME})]),
]

const ME_KINDS: Kind[] = [
    ['Balances.transfer_keep_alive', 6, 0],
    ['Identity.set_identity', 1, 0],
    ['Utility.batch_all', 2, 0],
]

const ME_BALANCES_KINDS: Kind[] = [
    ['Balances.transfer_keep_alive', 20, 0],
    ['Identity.set_identity', 1, 0],
    ['Utility.batch_all', 2, 0],
]

// dated inside the month whatever day the story runs, every third day back from the 28th
const inSeptember = (b: Mined, i: number) => {
    const timestamp = `2026-09-${String(28 - i * 3).padStart(2, '0')}T12:00:00.000Z`
    return {...b, extrinsics: b.extrinsics.map((x: Row) => ({...x, block: {...x.block, timestamp}}))}
}
const SEPTEMBER = Array.from({length: 10}, (_, i) => inSeptember(mined(HEAD - 30_000 - i * 1_200, [timestampSet, heartbeat]), i))

// the runtime upgrade referendum 2 enacted on testnet
const enacted = (id: string, address: number[], name: string, success = true) => {
    const [pallet, method] = name.split('.')
    return {id, address, pallet, method, success, block: {height: 382_603, timestamp: '2026-10-29T23:19:41.404Z', specVersion: 10_100}, extrinsic: null, referendum: {index: 2}}
}

export const EmptyChain: StoryObj = {
    ...pageStory({calls: [], extrinsicsConnection: {totalCount: 0}, callsConnection: {totalCount: 0}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No extrinsics yet.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['[All]'])
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['[All]', 'Success', 'Failed', 'Not applied'])
    }),
}

// genesis carries no timestamp, so the Date filter hides while the Signer filter stays available
export const GenesisNoTimestamp: StoryObj = {
    ...pageStory({blocks: [block(0, {timestamp: null})], calls: [], extrinsicsConnection: {totalCount: 0}, callsConnection: {totalCount: 0}}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('No extrinsics yet.')).toBeVisible()
        expect(canvas.queryByText('Date')).toBeNull()
        await expect(canvas.getByLabelText('Signer')).toBeVisible()
        expect(canvas.getAllByRole('button', {name: 'Apply'})).toHaveLength(1)
    }),
}

export const One: StoryObj = {
    ...list(
        take([mined(HEAD - 812_003, [timestampSet, (height: number) => signedCall(height, 'Identity.set_fee', {index: 0, fee: numn(2.5)}, {from: person(1)})])], x => x.pallet === 'Identity'),
        {},
        [['Identity.set_fee', 1, 0]]
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('1 matching')).toBeVisible()
        expect(canvas.getAllByRole('row')).toHaveLength(2)
        await expect(canvas.getByText('Identity.set_fee')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// every form a row takes. The live list only shows calls under a root when filtered
export const Many: StoryObj = {
    ...list(take(RECENT), {}, KINDS, [
        ...roots(take(RECENT)),
        enacted('referendum-2', [], 'Prime.upgrade'),
        enacted('referendum-3', [], 'Prime.upgrade', false),
        enacted('referendum-2-000000', [0], 'Treasury.spend'),
        ...hits([mined(HEAD - 12, [timestampSet, referendumSubmission])], c => c.method === 'submit'),
        ...hits([mined(HEAD - 30, [timestampSet, failedReferendumSubmission])], c => c.method === 'note_preimage'),
    ]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getAllByRole('link', {name: 'Referendum #2'})).toHaveLength(3)
        await expect(canvas.getAllByText('in Utility.batch_all')).toHaveLength(2)
        await expect(canvas.getByText('Not applied', {selector: '[data-slot=badge]'})).toBeInTheDocument()
        // enacted referendum calls have no extrinsic behind them and stay unexpandable
        const rows = canvas.getAllByRole('row').slice(1)
        const expandButtons = canvas.getAllByRole('button', {name: 'expand'})
        expect(expandButtons).toHaveLength(rows.length - 3)
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// page 2 preserves active filters across pager links and stays uncapped at exact 10,000 rows
export const Pagination: StoryObj = {
    ...list(
        [],
        {pallet: 'Balances', method: 'transfer_keep_alive', result: 'success', after: '2026-09-01', before: '2026-09-30', page: '2'},
        [['Balances.transfer_keep_alive', 10_000, 0]],
        hits(TRANSFERS, isTransfer)
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('10,000 matching')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.queryByText(/^Latest /)).toBeNull()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) {
            expect(params(a)).toMatchObject({pallet: 'Balances', method: 'transfer_keep_alive', result: 'success', after: '2026-09-01', before: '2026-09-30'})
        }
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...list([], {page: '5'}, [['Balances.transfer_keep_alive', 40, 0]], []),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('40 matching')).toBeVisible()
        await expect(canvas.getByText('No extrinsics yet.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        await expect(canvas.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const FilterPallet: StoryObj = {
    ...list([], {pallet: 'Balances'}, KINDS, hits(TRANSFERS, isTransfer)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('593 matching')).toBeVisible()
        expect(await filterOptions(canvasElement, 'Pallet')).toContain('[Balances 593]')
        expect(await filterOptions(canvasElement, 'Method')).toEqual(['[All]', 'transfer_all', 'transfer_allow_death', 'transfer_keep_alive'])
        expect(columnTexts(canvasElement, 'Call').every(c => c.startsWith('Balances.'))).toBe(true)
    }),
}

// every filter row keeps inside its card, the method select among them
export const FilterPalletAndMethod: StoryObj = {
    ...list([], {pallet: 'Balances', method: 'transfer_keep_alive'}, KINDS, hits(TRANSFERS, isTransfer)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('577 matching')).toBeVisible()
        expect(await filterOptions(canvasElement, 'Method')).toEqual(['All', 'transfer_all', 'transfer_allow_death', '[transfer_keep_alive]'])
        expect(columnTexts(canvasElement, 'Call').every(c => c.startsWith('Balances.transfer_keep_alive'))).toBe(true)
    }),
}

// a batch spreads over one row per matching call, each naming the root it sits in
export const FilterPalletInsideBatch: StoryObj = {
    ...list([], {pallet: 'Referenda'}, [['Referenda.set_metadata', 1, 0], ['Referenda.submit', 1, 0]], hits([mined(HEAD - 12, [timestampSet, referendumSubmission])], c => c.pallet === 'Referenda')),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('2 matching')).toBeInTheDocument()
        await expect(canvas.getAllByRole('link', {name: `${HEAD - 12}-1`})).toHaveLength(2)
        await expect(canvas.getByText('Referenda.submit')).toBeInTheDocument()
        await expect(canvas.getByText('Referenda.set_metadata')).toBeInTheDocument()
        await expect(canvas.getAllByText('in Utility.batch_all')).toHaveLength(2)
    }),
}

export const FilterSuccess: StoryObj = {
    ...list(take(RECENT, x => x.success === true), {result: 'success'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText(`${fmtInt(SUCCESS_TOTAL)} matching`)).toBeVisible()
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['All', '[Success]', 'Failed', 'Not applied'])
        expect(columnTexts(canvasElement, 'Result').every(r => r === 'Success')).toBe(true)
    }),
}

export const FilterFailed: StoryObj = {
    ...list(take(FAILURES, x => !x.success), {result: 'failed'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('13 matching')).toBeVisible()
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['All', 'Success', '[Failed]', 'Not applied'])
        expect(columnTexts(canvasElement, 'Result').every(r => r === 'Failed')).toBe(true)
    }),
}

// calls that never took effect only sit under a root, so asking for them lists calls
export const FilterNotApplied: StoryObj = {
    ...list([], {result: 'unapplied'}, [['Preimage.note_preimage', 5, 0, 1], ['Referenda.set_metadata', 4, 0, 1], ['Referenda.submit', 4, 0, 1]], hits([mined(HEAD - 30, [timestampSet, failedReferendumSubmission])], c => c.success === null)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('3 matching')).toBeInTheDocument()
        await expect(canvas.getAllByText('Not applied', {selector: '[data-slot=badge]'})).toHaveLength(3)
        await expect(canvas.getAllByText('in Utility.batch_all')).toHaveLength(3)
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['All', 'Success', 'Failed', '[Not applied]'])
    }),
}

// pallets that never failed list at 0, the chosen one among them
export const FilterNothingMatches: StoryObj = {
    ...list(take([]), {pallet: 'Referenda', result: 'failed'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching extrinsics.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['All', 'Balances 12', 'ConvictionVoting 1', 'Ethereum 0', 'Identity 0', 'ImOnline 0', 'Proxy 0', '[Referenda 0]', 'Timestamp 0', 'Utility 0', 'Vesting 0'])
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['All', 'Success', '[Failed]', 'Not applied'])
    }),
}

export const FilterSigner: StoryObj = {
    ...list(take(MY_BLOCKS, x => x.signer?.id === ME.id), {signer: ME_ADDR}, ME_KINDS),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const form = canvas.getByLabelText('Signer').closest('form')!
        expect(within(form).getByRole('link', {name: /^nu/})).toHaveAttribute('href', `/account/${ME_ADDR}`)
        expect(within(form).getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/extrinsics')
        await expect(canvas.getByText('9 matching')).toBeVisible()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({signer: ME_ADDR})
    }),
}

// an uppercase 32-byte hex account normalizes to lowercase for the query and resolves to the canonical SS58 link
export const FilterSignerHex: StoryObj = {
    ...pageStory(
        {
            callKinds,
            extrinsics: ({where}: {where?: Where}) => (where?.signer?.id_eq === ME.id ? take(MY_BLOCKS, x => x.signer?.id === ME.id) : []),
            calls: [],
            extrinsicsConnection: ({where}: {where?: Where}) => (where?.signer?.id_eq === ME.id ? counting(ME_KINDS)({where}) : {totalCount: 0}),
            callsConnection: counting(ME_KINDS),
        },
        {searchParams: {signer: `0x${ME.id.slice(2).toUpperCase()}`}}
    ),
    play: all(cardsFit, async ({canvas}) => {
        expect(canvas.queryByText('not an address')).toBeNull()
        const form = canvas.getByLabelText('Signer').closest('form')!
        expect(within(form).getByRole('link', {name: /^nu/})).toHaveAttribute('href', `/account/${ME_ADDR}`)
        expect(within(form).getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/extrinsics')
        await expect(canvas.getByText('9 matching')).toBeVisible()
    }),
}

// a foreign-prefix 32-byte ss58 signer filters by account id and resolves to the canonical Numen link
export const FilterSignerForeignSs58: StoryObj = {
    ...pageStory(
        {
            callKinds,
            extrinsics: ({where}: {where?: Where}) => (where?.signer?.id_eq === ME.id ? take(MY_BLOCKS, x => x.signer?.id === ME.id) : []),
            calls: [],
            extrinsicsConnection: ({where}: {where?: Where}) => (where?.signer?.id_eq === ME.id ? counting(ME_KINDS)({where}) : {totalCount: 0}),
            callsConnection: counting(ME_KINDS),
        },
        {searchParams: {signer: ss58Encode(ME.id, 42)}}
    ),
    play: async ctx => {
        await cardsFit(ctx)
        expect(ctx.canvas.queryByText('not an address')).toBeNull()
        const form = ctx.canvas.getByLabelText('Signer').closest('form')!
        expect(within(form).getByRole('link', {name: /^nu/})).toHaveAttribute('href', `/account/${ME_ADDR}`)
        expect(ctx.canvas.getByText('9 matching')).toBeInTheDocument()
    },
}

// combining signer and pallet switches to the calls table filtered by extrinsic signer, expanding inner batch calls
export const FilterSignerAndPallet: StoryObj = {
    ...pageStory(
        {
            callKinds,
            extrinsics: [],
            calls: ({where}: {where?: Where}) => (where?.extrinsic?.signerId_eq === ME.id && where?.pallet_eq === 'Balances' ? hits(MY_BLOCKS, isTransfer) : []),
            extrinsicsConnection: {totalCount: 0},
            callsConnection: ({where}: {where?: Where}) => (where?.extrinsic?.signerId_eq === ME.id ? counting(ME_BALANCES_KINDS)({where}) : {totalCount: 0}),
        },
        {searchParams: {signer: ME_ADDR, pallet: 'Balances'}}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('20 matching')).toBeVisible()
        await expect(canvas.getAllByText('in Utility.batch_all')).toHaveLength(14)
        const form = canvas.getByLabelText('Signer').closest('form')!
        expect(within(form).getByRole('link', {name: /^nu/})).toHaveAttribute('href', `/account/${ME_ADDR}`)
        expect(within(form).getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/extrinsics?pallet=Balances')
        expect(await filterOptions(canvasElement, 'Pallet')).toContain('[Balances 20]')
    }),
}

export const FilterSignerNotAnAddress: StoryObj = {
    ...list(take(RECENT), {signer: 'nu6LoXD3Vkgm'}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('not an address')).toBeVisible()
        const form = canvas.getByLabelText('Signer').closest('form')!
        expect(within(form).getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/extrinsics')
    }),
}

// a valid-checksum non-32-byte ss58 string is rejected as a signer address
export const FilterSignerNon32ByteSs58: StoryObj = {
    ...list(take(RECENT), {signer: encode({prefix: chainInfo.ss58, bytes: new Uint8Array(33).fill(0x22)})}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('not an address')).toBeVisible()
    }),
}

export const FilterDateRange: StoryObj = {
    ...list(take(SEPTEMBER), {after: '2026-09-01', before: '2026-09-30'}, [
        ['Balances.transfer_keep_alive', 41, 2],
        ['ImOnline.heartbeat', 17_280, 0],
        ['Timestamp.set', 259_200, 0],
        ['Utility.batch_all', 380, 0],
    ]),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('276,903 matching')).toBeVisible()
        await expect(canvas.getByRole('button', {name: '2026-09-01 to 2026-09-30'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/extrinsics')
    }),
}

const SEPTEMBER_KINDS: Kind[] = [
    ['Balances.transfer_keep_alive', 41, 2],
    ['ImOnline.heartbeat', 17_280, 0],
    ['Timestamp.set', 259_200, 0],
    ['Utility.batch_all', 380, 0],
]

export const FilterDateAfterOnly: StoryObj = {
    ...(() => {
        const rows = roots(take(SEPTEMBER))
        const ok = (where?: Where) => where?.blockHeight_gte != null && where?.blockHeight_lte == null
        return pageStory(
            {
                callKinds: callKindRows(SEPTEMBER_KINDS),
                extrinsics: [],
                calls: ({where}: {where?: Where}) => (ok(where) ? rows : []),
                extrinsicsConnection: {totalCount: 0},
                callsConnection: ({where}: {where?: Where}) => (ok(where) ? counting(SEPTEMBER_KINDS)({where}) : {totalCount: 0}),
            },
            {searchParams: {after: '2026-09-01'}}
        )
    })(),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('276,903 matching')).toBeVisible()
        await expect(canvas.getByRole('button', {name: '2026-09-01 to …'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/extrinsics')
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) {
            expect(params(a)).toMatchObject({after: '2026-09-01'})
            expect(params(a).before).toBeUndefined()
        }
        expectPagersFit(canvasElement)
    }),
}

export const FilterDateBeforeOnly: StoryObj = {
    ...(() => {
        const rows = roots(take(SEPTEMBER))
        const ok = (where?: Where) => where?.blockHeight_gte == null && where?.blockHeight_lte != null
        return pageStory(
            {
                callKinds: callKindRows(SEPTEMBER_KINDS),
                extrinsics: [],
                calls: ({where}: {where?: Where}) => (ok(where) ? rows : []),
                extrinsicsConnection: {totalCount: 0},
                callsConnection: ({where}: {where?: Where}) => (ok(where) ? counting(SEPTEMBER_KINDS)({where}) : {totalCount: 0}),
            },
            {searchParams: {before: '2026-09-30'}}
        )
    })(),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('276,903 matching')).toBeVisible()
        await expect(canvas.getByRole('button', {name: '… to 2026-09-30'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/extrinsics')
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) {
            expect(params(a)).toMatchObject({before: '2026-09-30'})
            expect(params(a).after).toBeUndefined()
        }
        expectPagersFit(canvasElement)
    }),
}

// an inverted block height range short-circuits to an empty table with zeroed pallet counts
export const FilterDateEmptyRange: StoryObj = {
    ...pageStory(
        {
            blocks: ({where}: {where?: {height_eq?: number; timestamp_gte?: string; timestamp_lte?: string}} = {}) => {
                if (where?.height_eq === 0) return [{height: 0, hash: GENESIS_HASH}]
                if (where?.timestamp_gte != null) return [{height: 900_000}]
                if (where?.timestamp_lte != null) return [{height: 800_000}]
                return [{height: HEAD, timestamp: '2026-11-20T12:00:00.000Z', specVersion: 10200}]
            },
            callKinds,
            calls: roots(take(RECENT)),
            extrinsicsConnection: counting(KINDS),
            callsConnection: counting(KINDS),
        },
        {searchParams: {after: '2026-09-30', before: '2026-09-01'}}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('0 matching')).toBeVisible()
        await expect(canvas.getByText('No matching extrinsics.')).toBeVisible()
        await expect(canvas.getByRole('button', {name: '2026-09-30 to 2026-09-01'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/extrinsics')
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['[All]', 'Balances 0', 'ConvictionVoting 0', 'Ethereum 0', 'Identity 0', 'ImOnline 0', 'Proxy 0', 'Referenda 0', 'Timestamp 0', 'Utility 0', 'Vesting 0'])
    }),
}

// invalid calendar dates stay out of the query, both an out-of-range month and a rolled-over day
export const FilterInvalidDate: StoryObj = {
    ...(() => {
        const extrinsics = take(RECENT)
        return pageStory(
            {
                callKinds,
                calls: ({where}: {where?: Where}) => (where?.blockHeight_gte != null || where?.blockHeight_lte != null ? [] : roots(extrinsics)),
                extrinsicsConnection: ({where}: {where?: Where}) => (where?.blockHeight_gte != null || where?.blockHeight_lte != null ? {totalCount: 0} : counting(KINDS)({where})),
                callsConnection: ({where}: {where?: Where}) => (where?.blockHeight_gte != null || where?.blockHeight_lte != null ? {totalCount: 0} : counting(KINDS)({where})),
            },
            {searchParams: {after: '2026-13-45', before: '2026-02-30'}}
        )
    })(),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByRole('link', {name: `${HEAD}-0`})).toBeInTheDocument()
        await expect(canvas.getByRole('button', {name: 'Any date'})).toBeInTheDocument()
        await expect(canvas.queryByRole('link', {name: 'clear'})).toBeNull()
    }),
}

// unknown pallet and result values stay out of the query and leave every filter on All
export const FilterInvalidParams: StoryObj = {
    ...(() => {
        const rows = roots(take(RECENT))
        const clean = (where?: Where) => !where?.pallet_eq && !where?.method_eq && where?.success_eq == null && where?.success_isNull == null
        return pageStory(
            {
                callKinds,
                calls: ({where}: {where?: Where}) => (clean(where) ? rows : []),
                extrinsicsConnection: counting(KINDS),
                callsConnection: counting(KINDS),
            },
            {searchParams: {pallet: 'NoSuchPallet', method: 'transfer_keep_alive', result: 'bogus'}}
        )
    })(),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('link', {name: `${HEAD}-0`})).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Pallet')).toContain('[All]')
        expect(canvas.queryByText('Method')).toBeNull()
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['[All]', 'Success', 'Failed', 'Not applied'])
    }),
}

// a method belonging to another pallet and a bogus result are stripped while the valid pallet stays active
export const FilterMismatchedMethod: StoryObj = {
    ...(() => {
        const rows = hits(TRANSFERS, isTransfer)
        const ok = (where?: Where) => where?.pallet_eq === 'Balances' && !where?.method_eq && where?.success_eq == null && where?.success_isNull == null
        return pageStory(
            {
                callKinds,
                calls: ({where}: {where?: Where}) => (ok(where) ? rows : []),
                extrinsicsConnection: counting(KINDS),
                callsConnection: counting(KINDS),
            },
            {searchParams: {pallet: 'Balances', method: 'heartbeat', result: 'bogus'}}
        )
    })(),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('593 matching')).toBeVisible()
        expect(await filterOptions(canvasElement, 'Pallet')).toContain('[Balances 593]')
        expect(await filterOptions(canvasElement, 'Method')).toEqual(['[All]', 'transfer_all', 'transfer_allow_death', 'transfer_keep_alive'])
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['[All]', 'Success', 'Failed', 'Not applied'])
        expect(columnTexts(canvasElement, 'Call').every(c => c.startsWith('Balances.'))).toBe(true)
    }),
}

export const DatePickerOpen: StoryObj = {
    ...list(take(RECENT)),
    play: async ({canvasElement}) => {
        await userEvent.click(within(canvasElement).getByRole('button', {name: /any date/i}))
        await waitFor(() => expect(within(document.body).getByRole('grid')).toBeVisible())
    },
}
