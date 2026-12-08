import {encode} from '@subsquid/ss58'
import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, HEAD, hex, numn, person} from '../../../../mock/fixtures.js'
import {batchAll, busy, failedReferendumSubmission, failedTransfer, failedVoteRemoval, heartbeat, mined, referendumSubmission, signedCall, timestampSet, transfer} from '../../../../mock/fixtures/blocks.js'
import {cardsFit, filterOptions} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import ExtrinsicsPage from './page'

export default {title: 'Pages/Extrinsics/List', ...pageMeta(ExtrinsicsPage)}

type Mined = ReturnType<typeof mined>
type Row = Mined['extrinsics'][number]
type Call = Mined['calls'][number]
type Kind = [id: string, ok: number, failed: number, unapplied?: number]
type Where = {pallet_eq?: string; method_eq?: string; success_eq?: boolean; success_isNull?: boolean; blockHeight_gte?: number; blockHeight_lte?: number}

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
const MY_BLOCKS = [
    ...Array.from({length: 6}, (_, i) => mined(HEAD - 15 - i * 2_903, [timestampSet, (height: number) => transfer(height, {from: ME})])),
    ...[0, 1].map(i => mined(HEAD - 40_000 - i * 9_000, [timestampSet, (height: number) => batchAll(height, {from: ME})])),
    mined(HEAD - 812_003, [timestampSet, (height: number) => signedCall(height, 'Identity.set_identity', {info: {display: {__kind: 'Raw13', value: hex('Polaris Guild')}}}, {from: ME})]),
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
    play: async ({canvas}) => {
        await expect(canvas.getAllByRole('link', {name: 'Referendum #2'})).toHaveLength(3)
        await expect(canvas.getAllByText('in Utility.batch_all')).toHaveLength(2)
        await expect(canvas.getByText('Not applied', {selector: '[data-slot=badge]'})).toBeInTheDocument()
        // enacted referendum calls have no extrinsic behind them and stay unexpandable
        const rows = canvas.getAllByRole('row').slice(1)
        const expandButtons = canvas.getAllByRole('button', {name: 'expand'})
        expect(expandButtons).toHaveLength(rows.length - 3)
    },
}

export const EmptyChain: StoryObj = {
    ...pageStory({calls: [], extrinsicsConnection: {totalCount: 0}, callsConnection: {totalCount: 0}}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No extrinsics yet.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['[All]'])
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['[All]', 'Success', 'Failed', 'Not applied'])
    },
}

export const FilterPallet = list([], {pallet: 'Balances'}, KINDS, hits(TRANSFERS, isTransfer))

// every filter row keeps inside its card, the method select among them
export const FilterPalletAndMethod: StoryObj = {...list([], {pallet: 'Balances', method: 'transfer_keep_alive'}, KINDS, hits(TRANSFERS, isTransfer)), play: cardsFit}

export const FilterOneMatch = list([], {pallet: 'Identity', method: 'set_fee'}, KINDS, hits([mined(HEAD - 812_003, [timestampSet, (height: number) => signedCall(height, 'Identity.set_fee', {index: 0, fee: numn(2.5)}, {from: person(1)})])], c => c.pallet === 'Identity'))

// a batch spreads over one row per matching call, each naming the root it sits in
export const FilterPalletInsideBatch: StoryObj = {
    ...list([], {pallet: 'Referenda'}, [['Referenda.set_metadata', 1, 0], ['Referenda.submit', 1, 0]], hits([mined(HEAD - 12, [timestampSet, referendumSubmission])], c => c.pallet === 'Referenda')),
    play: async ({canvas}) => {
        await expect(canvas.getByText('2 matching')).toBeInTheDocument()
        await expect(canvas.getAllByRole('link', {name: `${HEAD - 12}-1`})).toHaveLength(2)
        await expect(canvas.getByText('Referenda.submit')).toBeInTheDocument()
        await expect(canvas.getByText('Referenda.set_metadata')).toBeInTheDocument()
        await expect(canvas.getAllByText('in Utility.batch_all')).toHaveLength(2)
    },
}

// calls that never took effect only sit under a root, so asking for them lists calls
export const FilterNotApplied: StoryObj = {
    ...list([], {result: 'unapplied'}, [['Preimage.note_preimage', 5, 0, 1], ['Referenda.set_metadata', 4, 0, 1], ['Referenda.submit', 4, 0, 1]], hits([mined(HEAD - 30, [timestampSet, failedReferendumSubmission])], c => c.success === null)),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('3 matching')).toBeInTheDocument()
        await expect(canvas.getAllByText('Not applied', {selector: '[data-slot=badge]'})).toHaveLength(3)
        await expect(canvas.getAllByText('in Utility.batch_all')).toHaveLength(3)
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['All', 'Success', 'Failed', '[Not applied]'])
    },
}

export const FilterFailed = list(take(FAILURES, x => !x.success), {result: 'failed'})

// pallets that never failed list at 0, the chosen one among them
export const FilterNothingMatches: StoryObj = {
    ...list(take([]), {pallet: 'Referenda', result: 'failed'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching extrinsics.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['All', 'Balances 12', 'ConvictionVoting 1', 'Ethereum 0', 'Identity 0', 'ImOnline 0', 'Proxy 0', '[Referenda 0]', 'Timestamp 0', 'Utility 0', 'Vesting 0'])
        expect(await filterOptions(canvasElement, 'Result')).toEqual(['All', 'Success', '[Failed]', 'Not applied'])
    },
}

export const FilterSigner: StoryObj = {
    ...list(take(MY_BLOCKS, x => x.signer?.id === ME.id), {signer: ss58Encode(ME.id, chainInfo.ss58)}, [
        ['Balances.transfer_keep_alive', 6, 0],
        ['Identity.set_identity', 1, 0],
        ['Utility.batch_all', 2, 0],
    ]),
    play: cardsFit,
}

export const FilterSignerNotAnAddress = list(take(RECENT), {signer: 'nu6LoXD3Vkgm'})

const ME_KINDS: Kind[] = [
    ['Balances.transfer_keep_alive', 6, 0],
    ['Identity.set_identity', 1, 0],
    ['Utility.batch_all', 2, 0],
]

// a foreign-prefix 32-byte ss58 signer filters by account id and resolves to the canonical Numen link
export const FilterSignerForeignSs58: StoryObj = {
    ...pageStory(
        {
            callKinds,
            extrinsics: ({where}: {where?: {signer?: {id_eq?: string}}}) => (where?.signer?.id_eq === ME.id ? take(MY_BLOCKS, x => x.signer?.id === ME.id) : []),
            calls: [],
            extrinsicsConnection: ({where}: {where?: Where & {signer?: {id_eq?: string}}}) => (where?.signer?.id_eq === ME.id ? counting(ME_KINDS)({where}) : {totalCount: 0}),
            callsConnection: counting(ME_KINDS),
        },
        {searchParams: {signer: ss58Encode(ME.id, 42)}}
    ),
    play: async ctx => {
        await cardsFit(ctx)
        expect(ctx.canvas.queryByText('not an address')).toBeNull()
        const form = ctx.canvas.getByLabelText('Signer').closest('form')!
        expect(within(form).getByRole('link', {name: /^nu/})).toHaveAttribute('href', `/account/${ss58Encode(ME.id, chainInfo.ss58)}`)
        expect(ctx.canvas.getByText('9 matching')).toBeInTheDocument()
    },
}

// a valid-checksum non-32-byte ss58 string is rejected as a signer address
export const FilterSignerNon32ByteSs58: StoryObj = {
    ...list(take(RECENT), {signer: encode({prefix: chainInfo.ss58, bytes: new Uint8Array(33).fill(0x22)})}),
    play: async ({canvas}) => {
        expect(canvas.getByText('not an address')).toBeVisible()
    },
}

export const FilterDateRange = list(take(SEPTEMBER), {after: '2026-09-01', before: '2026-09-30'}, [
    ['Balances.transfer_keep_alive', 41, 2],
    ['ImOnline.heartbeat', 17_280, 0],
    ['Timestamp.set', 259_200, 0],
    ['Utility.batch_all', 380, 0],
])

// the canned rows only answer a query without a date, so they show while the bad day stays out of it
const badDay = (after: string): StoryObj => {
    const extrinsics = take(RECENT)
    return {
        ...pageStory(
            {
                callKinds,
                calls: ({where}: {where?: Where}) => (where?.blockHeight_gte != null || where?.blockHeight_lte != null ? [] : roots(extrinsics)),
                extrinsicsConnection: ({where}: {where?: Where}) => (where?.blockHeight_gte != null || where?.blockHeight_lte != null ? {totalCount: 0} : counting(KINDS)({where})),
                callsConnection: ({where}: {where?: Where}) => (where?.blockHeight_gte != null || where?.blockHeight_lte != null ? {totalCount: 0} : counting(KINDS)({where})),
            },
            {searchParams: {after}}
        ),
        play: async ({canvas}) => {
            await expect(canvas.getByRole('link', {name: `${HEAD}-0`})).toBeInTheDocument()
            await expect(canvas.getByRole('button', {name: 'Any date'})).toBeInTheDocument()
            await expect(canvas.queryByRole('link', {name: 'clear'})).toBeNull()
        },
    }
}

export const FilterDateNoSuchMonth = badDay('2026-13-45')

export const FilterDateNoSuchDay = badDay('2026-02-30')

export const DatePickerOpen: StoryObj = {
    ...list(take(RECENT)),
    play: async ({canvasElement}) => {
        await userEvent.click(within(canvasElement).getByRole('button', {name: /any date/i}))
    },
}
