import type {ReactNode} from 'react'
import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, waitFor, within} from 'storybook/test'
import {notedLines, type Use} from '@/lib/argMarks'
import {
    describeArgs,
    describeError,
    describeEvent,
    describeNotedBytes,
    describeProposalArgs,
    findBytes,
    nodesOf,
    type NotedPreimage,
    type Preimage,
    withCallViews,
} from '@/lib/args'
import {blake2_256} from '@/lib/hash'
import {runtimeAt} from '@/lib/runtime'
import {ss58Encode} from '@/lib/ss58'
import {block, hashOf, PEOPLE} from '../../../mock/fixtures.js'
import {CHAIN_PROPS} from '../../../mock/fixtures/blocks.js'
import {all, expectFits} from '../../.storybook/fit'
import {shortAddr} from './AddressText'
import {ArgsTable, ArgsView} from './ArgsTable'

const meta = {title: 'Components/ArgsTable'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>
type Context = Parameters<NonNullable<Story['play']>>[0]

const SPEC = block(0).specVersion

// mainnet calls with args shaped as the indexer stores them
const ALICE = '0x246363e2d8802ebe387d91df0c9ca0f8b88e5d7e7626e5aad3f00eec80e7ba61'
const BOB = '0x1c0d1202d6b7983fdc6efad78298eff2b22a4e31363e245f3fac257b4236d73c'
const ID = (value: string) => ({__kind: 'Id', value})
const SPEND = '0x17051f0000004a48011416954508' + BOB.slice(2) + '01ca1d0200'
const PROPOSAL_TEXT = '0x' + Buffer.from('Creation of the first DEX liquidity pool\n\nThis proposal creates the first DEX liquidity pool for NUMN.').toString('hex')
const DEX = 'Creation of Numen’s First DEX Liquidity Pool'

const view = (pallet: string, method: string, args: unknown, nested = false) => describeArgs({pallet, method, args, specVersion: SPEC, nested})!

const SUBMIT = {proposal: {value: SPEND, __kind: 'Inline'}, proposalOrigin: {value: {__kind: 'BigSpender'}, __kind: 'Origins'}, enactmentMoment: {value: 8640, __kind: 'After'}}

const EVM_CALL_BASE = {
    source: '0x6be02d1d3665660d22ff9624b7be0551ee1ac91b',
    target: '0x0000000000000000000000000000000000000800',
    input: '0x',
    value: '2500000000000000000',
    gasLimit: '21000',
    maxFeePerGas: '1000000000000',
    maxPriorityFeePerGas: '1500000000',
    nonce: null,
    accessList: [],
    authorizationList: [],
}

function Section({label, children}: {label: string; children: ReactNode}) {
    return (
        <section data-case={label} className="min-w-0 space-y-1.5">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div data-case-body className="min-w-0">
                {children}
            </div>
        </section>
    )
}

function caseBox(root: HTMLElement, label: string): HTMLElement {
    const el = root.querySelector<HTMLElement>(`[data-case="${label}"] > [data-case-body]`)
    if (!el) throw new Error(`missing case ${label}`)
    return el
}

const fitsTables = (root: Element) => expectFits(...root.querySelectorAll('[data-slot=args-table]'))

function story(pallet: string, method: string, args: unknown, shows: string[], nested = false): Story {
    const node = view(pallet, method, args, nested)
    return {
        render: () => <ArgsTable node={node} chain={CHAIN_PROPS} />,
        play: async ({canvas, canvasElement}) => {
            for (const text of shows) await expect(canvas.getAllByText(text, {exact: false})[0]).toBeVisible()
            fitsTables(canvasElement)
        },
    }
}

function eventStory(pallet: string, method: string, args: unknown, shows: string[]): Story {
    const node = describeEvent({pallet, method, args, specVersion: SPEC})!
    return {
        render: () => <ArgsTable node={node} chain={CHAIN_PROPS} />,
        play: async ({canvas, canvasElement}) => {
            for (const text of shows) await expect(canvas.getAllByText(text, {exact: false})[0]).toBeVisible()
            fitsTables(canvasElement)
        },
    }
}

const textHex = (text: string) => `0x${Buffer.from(text).toString('hex')}`

const hexHash = (hex: string) => blake2_256(Uint8Array.from(hex.slice(2).match(/../g) ?? [], byte => parseInt(byte, 16)))

const encodedCall = (call: unknown) => `0x${Buffer.from(runtimeAt(SPEC)!.encodeCall(call as never)).toString('hex')}`

const REMARK = {__kind: 'System', value: {__kind: 'remark', remark: '0x'}}

const BINARY_REMARK = `0x${'ab'.repeat(32)}`

const BINARY_CALL = {__kind: 'System', value: {__kind: 'remark', remark: BINARY_REMARK}}

const REMARK_HASH = blake2_256(new Uint8Array(32).fill(0xab))

const LONG_REMARK_TEXT = `${'a'.repeat(4096)} and the rest`

const callRow = (pallet: string, method: string, args: unknown, subcalls: unknown[] = []) => ({id: 'call', pallet, method, args, block: {specVersion: SPEC}, subcalls})

function callView(pallet: string, method: string, args: unknown, subcalls: unknown[] = []) {
    return withCallViews([callRow(pallet, method, args, subcalls)])[0]
}

// a call as its row in the call tree gets it, args trimmed, JSON one click away
function inCallTree(pallet: string, method: string, args: unknown, subcalls: unknown[] = []): Story {
    const row = callView(pallet, method, args, subcalls)
    return {render: () => <ArgsView node={row.view} raw={row.args} chain={CHAIN_PROPS} />}
}

const openTab = (root: HTMLElement, name: 'Table' | 'JSON', userEvent: Context['userEvent']) => userEvent.click(within(root).getAllByRole('tab', {name})[0])

const remark = (hex: string) => inCallTree('System', 'remark', {remark: hex})

const WASM = '0x' + Array.from({length: 31_250}, (_, i) => hashOf('wasm', i).slice(2)).join('')

const SHORT_TEXT = textHex('A short preimage')

const ONE_BYTE = '0xab'

const NINE_BYTES = `0x${'ab'.repeat(9)}`

const TEN_BYTES = `0x${'ab'.repeat(10)}`

const SHORT_CODE = `0x${'ab'.repeat(32)}`

const LONG_REMARK = `0x${'ab'.repeat(2048)}`

const NUL_REMARK = '0x68656c6c6f00776f726c64'

const REMARK_TEXT = 'A short remark'

const REMARK_LINES = 'Line one of a remark\nLine two'

const AT_LIMIT = `${'界'.repeat(1365)}a`

// 4,097 UTF-8 bytes, splitting the final 4-byte emoji across the 4,096 byte preview edge
const SPLIT_LONG_TEXT = `a${'😀'.repeat(1024)}`
const SPLIT_LONG_PREVIEW = `a${'😀'.repeat(1023)}`

const bytesApi = (text: string) => [http.get('*/api/bytes', () => HttpResponse.text(text))]

const LONG_MARKDOWN = `# Marketing budget\n\nThis referendum allocates **2,000,000 NUMN** from the treasury to community airdrops and task rewards.`

const centerY = (el: Element) => {
    const {top, height} = el.getBoundingClientRect()
    return top + height / 2
}

const BIG_CODE = `0x${'cd'.repeat(20_000)}`
const ASCII_CODE = textHex('plain ascii code')

const OLD_TEXT = '0x4294d175c4b9317b8ac763fe35734c956e2f61e7c98a9836f34e0c3f1a46bb3f'
const TEXT: Preimage = {kind: 'text', referendum: 0, title: 'Creation of the first DEX liquidity pool', text: 'Creation of the first DEX liquidity pool\n\nThis proposal creates the first DEX liquidity pool for NUMN.'}

const LOOKUP = {...SUBMIT, proposal: {__kind: 'Lookup', hash: OLD_TEXT, len: 10}}

const GRANT = view('Treasury', 'spend', {amount: '10000000000000000000000000', beneficiary: BOB, validFrom: null})

const INFO = {display: '0x68617070796368696e61', x: '0x', bio: '0x', web: '0x', email: '0x', avatar: '0x', github: '0x', matrix: '0x', discord: '0x', telegram: '0x'}
const emptyFields = story('Identity', 'set_identity', {info: INFO}, ['happychina', 'telegram'])

const evmCall = story('EVM', 'call', EVM_CALL_BASE, ['21,000'])

function markedLookup(preimage: Preimage) {
    const node = view('Referenda', 'submit', LOOKUP)
    for (const hex of nodesOf([node], 'hex')) hex.preimage = preimage
    return node
}

function unnoteWith(noted: NotedPreimage) {
    const node = view('Preimage', 'unnote_preimage', {hash: OLD_TEXT})
    for (const hex of nodesOf([node], 'hex')) hex.noted = noted
    return node
}

// every cell starts on a column line of the outermost table, whatever the width
function expectColumnsAligned(table: HTMLElement) {
    const grid = table.querySelector<HTMLElement>(':scope > .grid')!
    let at = grid.getBoundingClientRect().left
    const lines = [at, ...getComputedStyle(grid).gridTemplateColumns.split(' ').map(w => (at += parseFloat(w)))]
    for (const cell of grid.querySelectorAll<HTMLElement>('.px-3')) {
        if (cell.closest('[data-slot=args-table]') !== table) continue
        const left = cell.getBoundingClientRect().left
        expect(lines.some(line => Math.abs(line - left) < 0.5), `${cell.textContent} starts at ${left}, off the lines ${lines.join(', ')}`).toBe(true)
    }
}

export const AccountsByIdentity: Story = (() => {
    const people = [PEOPLE[0], PEOPLE[8], PEOPLE[2]]
    const listNode = view('Identity', 'set_subs', {subs: people.map(p => [p.id, {__kind: 'None'}])})
    nodesOf([listNode], 'account').forEach((a, i) => (a.acc = people[i]))

    const transferNode = view('Balances', 'transfer_keep_alive', {dest: ID(PEOPLE[1].id), value: '1000000000000000000'})
    nodesOf([transferNode], 'account')[0].acc = PEOPLE[1]

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="list short mode">
                    <ArgsTable node={listNode} chain={CHAIN_PROPS} />
                </Section>
                <Section label="field full mode">
                    <ArgsTable node={transferNode} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            const list = within(caseBox(canvasElement, 'list short mode'))
            await expect(list.getByRole('link', {name: 'Polaris Guild'})).toBeVisible()
            await expect(list.getByRole('link', {name: 'Polaris Guild/payouts'})).toBeVisible()
            await expect(list.getByRole('link', {name: shortAddr(ss58Encode(PEOPLE[2].id, CHAIN_PROPS.ss58))})).toBeVisible()

            const field = within(caseBox(canvasElement, 'field full mode'))
            const orbit = field.getByRole('link', {name: 'Orbit Labs'})
            await expect(orbit).toBeVisible()
            await expect(orbit).toHaveAttribute('href', `/account/${ss58Encode(PEOPLE[1].id, CHAIN_PROPS.ss58)}`)

            fitsTables(canvasElement)
        },
    }
})()

export const ArgsViewFallback: Story = {
    render: () => (
        <div className="space-y-4">
            <Section label="raw object">
                <ArgsView node={null} raw={{dest: ID(ALICE), value: '1'}} chain={CHAIN_PROPS} />
            </Section>
            <Section label="raw null">
                <ArgsView node={null} raw={null} chain={CHAIN_PROPS} />
            </Section>
            <Section label="raw undefined">
                <ArgsView node={null} raw={undefined} chain={CHAIN_PROPS} />
            </Section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const objBox = caseBox(canvasElement, 'raw object')
        expect(within(objBox).queryAllByRole('tab')).toEqual([])
        await expect(objBox.querySelector('pre')).toBeVisible()
        expect(objBox.textContent).toContain(ALICE)
        expect(objBox.textContent).toContain('"value": "1"')

        for (const label of ['raw null', 'raw undefined']) {
            const box = caseBox(canvasElement, label)
            expect(within(box).queryAllByRole('tab')).toEqual([])
            expect(box.querySelector('pre')).toBeNull()
            await expect(within(box).getByText('—')).toBeVisible()
        }

        expectFits(canvasElement.firstElementChild!)
    },
}

export const BaseFeeElasticity: Story = (() => {
    const node = view('BaseFee', 'set_elasticity', {elasticity: 125000})
    return {
        render: () => <ArgsTable node={node} chain={CHAIN_PROPS} />,
        play: async ({canvas, canvasElement}) => {
            await expect(canvas.getByText('12.50%')).toBeVisible()
            fitsTables(canvasElement)
        },
    }
})()

// the batch's own JSON holds the call it wraps, so that copy is summarized too
export const BatchedNotePreimage: Story = {
    ...inCallTree('Utility', 'batch_all', {calls: [{__kind: 'Preimage', value: {__kind: 'note_preimage', bytes: SHORT_TEXT}}]}, [{}]),
    play: async ({canvasElement, userEvent}) => {
        await openTab(canvasElement, 'JSON', userEvent)
        expect(canvasElement.textContent).toContain('(16 bytes)')
        expect(canvasElement.textContent).not.toContain(SHORT_TEXT)
        await openTab(canvasElement, 'Table', userEvent)
        fitsTables(canvasElement)
    },
}

export const BinaryRemarks: Story = (() => {
    const emptyRow = callView('System', 'remark', {remark: '0x'})
    const shortRow = callView('System', 'remark', {remark: '0x00ff10'})
    const nulRow = callView('System', 'remark', {remark: NUL_REMARK})
    const longRow = callView('System', 'remark', {remark: LONG_REMARK})
    const withEvent = view('System', 'remark_with_event', {remark: BINARY_REMARK})
    const nested = view('Scheduler', 'schedule_after', {after: 100, maybePeriodic: null, priority: 63, call: BINARY_CALL})

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="empty">
                    <ArgsView node={emptyRow.view} raw={emptyRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="short binary">
                    <ArgsView node={shortRow.view} raw={shortRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="control character">
                    <ArgsView node={nulRow.view} raw={nulRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="long binary">
                    <ArgsView node={longRow.view} raw={longRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="remark_with_event">
                    <ArgsTable node={withEvent} chain={CHAIN_PROPS} />
                </Section>
                <Section label="nested in Scheduler.schedule_after">
                    <ArgsTable node={nested} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement, userEvent}) => {
            const emptyBox = caseBox(canvasElement, 'empty')
            await expect(within(emptyBox).getByText('—')).toBeVisible()
            expect(within(emptyBox).queryByRole('link', {name: 'download'})).toBeNull()
            await openTab(emptyBox, 'JSON', userEvent)
            expect(emptyBox.textContent).toContain('0x (0 bytes)')
            await openTab(emptyBox, 'Table', userEvent)

            const shortBox = caseBox(canvasElement, 'short binary')
            await expect(within(shortBox).getByText('0x00ff10 (3 bytes)')).toBeVisible()
            await expect(within(shortBox).getByText(hexHash('0x00ff10'))).toBeVisible()
            await expect(within(shortBox).getByRole('link', {name: 'download'})).toBeVisible()
            await openTab(shortBox, 'JSON', userEvent)
            expect(shortBox.textContent).toContain('0x00ff10 (3 bytes)')
            await openTab(shortBox, 'Table', userEvent)

            const nulBox = caseBox(canvasElement, 'control character')
            const nulSummary = `${NUL_REMARK.slice(0, 10)}…${NUL_REMARK.slice(-8)} (11 bytes)`
            await expect(within(nulBox).getByText(nulSummary)).toBeVisible()
            expect(within(nulBox).queryByText('UTF-8', {exact: false})).toBeNull()
            expect(within(nulBox).queryByText('hello', {exact: false})).toBeNull()
            await openTab(nulBox, 'JSON', userEvent)
            expect(nulBox.textContent).toContain(nulSummary)
            await openTab(nulBox, 'Table', userEvent)

            const longBox = caseBox(canvasElement, 'long binary')
            const longSummary = `${LONG_REMARK.slice(0, 10)}…${LONG_REMARK.slice(-8)} (2,048 bytes)`
            await expect(within(longBox).getByText(longSummary)).toBeVisible()
            await expect(within(longBox).getByText(hexHash(LONG_REMARK))).toBeVisible()
            await expect(within(longBox.querySelector<HTMLElement>('[data-slot=args-table]')!).getByRole('button', {name: 'copy'})).toBeVisible()
            expect(within(longBox).getByRole('link', {name: 'download'}).getAttribute('href')).toMatch(new RegExp(`^/api/bytes\\?call=.+&hash=${hexHash(LONG_REMARK)}$`))
            expect(longBox.textContent).not.toContain(LONG_REMARK)
            await openTab(longBox, 'JSON', userEvent)
            expect(longBox.textContent).toContain('(2,048 bytes)')
            expect(longBox.textContent).not.toContain(LONG_REMARK)
            await openTab(longBox, 'Table', userEvent)

            const eventBox = caseBox(canvasElement, 'remark_with_event')
            await expect(within(eventBox).getByText('0xabababab…abababab (32 bytes)')).toBeVisible()
            await expect(within(eventBox).getByText(REMARK_HASH)).toBeVisible()

            const nestedBox = caseBox(canvasElement, 'nested in Scheduler.schedule_after')
            await expect(within(nestedBox).getByText('0xabababab…abababab (32 bytes)')).toBeVisible()

            fitsTables(canvasElement)
        },
    }
})()

// a block number field that counts blocks reads as a span, the one that names a block links to it
export const BlockSpanAndHeight: Story = {
    render: () => (
        <div className="space-y-4">
            <Section label="after span">
                <ArgsTable node={view('Scheduler', 'schedule_after', {after: 100, maybePeriodic: null, priority: 63, call: REMARK})} chain={CHAIN_PROPS} />
            </Section>
            <Section label="when height">
                <ArgsTable node={view('Scheduler', 'schedule', {when: 100, maybePeriodic: null, priority: 63, call: REMARK})} chain={CHAIN_PROPS} />
            </Section>
            <Section label="delay span">
                <ArgsTable node={view('Proxy', 'add_proxy', {delegate: ID(ALICE), proxyType: {__kind: 'Governance'}, delay: 14400})} chain={CHAIN_PROPS} />
            </Section>
            <Section label="periodic span">
                <ArgsTable node={view('Scheduler', 'schedule_after', {after: 100, maybePeriodic: [14400, 3], priority: 63, call: REMARK})} chain={CHAIN_PROPS} />
            </Section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const afterBox = within(caseBox(canvasElement, 'after span'))
        await expect(afterBox.getByText('100 blocks')).toBeVisible()
        expect(afterBox.queryByRole('link', {name: '#100'})).toBeNull()

        const whenBox = within(caseBox(canvasElement, 'when height'))
        await expect(whenBox.getByRole('link', {name: '#100'})).toHaveAttribute('href', '/block/100')
        expect(whenBox.queryByText('100 blocks')).toBeNull()

        const delayBox = within(caseBox(canvasElement, 'delay span'))
        await expect(delayBox.getByText('14,400 blocks')).toBeVisible()
        await expect(delayBox.getByText('Governance')).toBeVisible()
        expect(delayBox.queryByRole('link', {name: '#14,400'})).toBeNull()

        const periodicBox = within(caseBox(canvasElement, 'periodic span'))
        await expect(periodicBox.getByText('14,400 blocks')).toBeVisible()
        await expect(periodicBox.getByText('period')).toBeVisible()
        await expect(periodicBox.getByText('count')).toBeVisible()
        await expect(periodicBox.getByText('3')).toBeVisible()
        expect(periodicBox.queryByRole('link', {name: '#14,400'})).toBeNull()

        fitsTables(canvasElement)
    },
}

export const BountyLinks: Story = (() => {
    const untitled = view('Bounties', 'approve_bounty', {bountyId: 3})
    const titledNode = view('Bounties', 'approve_bounty', {bountyId: 3})
    nodesOf([titledNode], 'bounty')[0].title = 'Audit of the PoScan verifier'
    const child = view('ChildBounties', 'accept_curator', {parentBountyId: 3, childBountyId: 7})

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="untitled">
                    <ArgsTable node={untitled} chain={CHAIN_PROPS} />
                </Section>
                <Section label="titled">
                    <ArgsTable node={titledNode} chain={CHAIN_PROPS} />
                </Section>
                <Section label="child bounty guard">
                    <ArgsTable node={child} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            const untitledBox = within(caseBox(canvasElement, 'untitled'))
            await expect(untitledBox.getByRole('link', {name: '#3'})).toHaveAttribute('href', '/bounty/3')
            expect(untitledBox.queryByText('·', {exact: false})).toBeNull()

            const titledBox = within(caseBox(canvasElement, 'titled'))
            await expect(titledBox.getByRole('link', {name: /#3\s*·\s*Audit of the PoScan verifier/})).toHaveAttribute('href', '/bounty/3')

            const childBox = within(caseBox(canvasElement, 'child bounty guard'))
            const links = childBox.getAllByRole('link')
            expect(links).toHaveLength(1)
            await expect(links[0]).toHaveAttribute('href', '/bounty/3')
            const childId = childBox.getByText('7')
            await expect(childId).toBeVisible()
            expect(childId.closest('a')).toBeNull()

            fitsTables(canvasElement)
        },
    }
})()

export const ConvictionVotes: Story = {
    render: () => (
        <div className="space-y-4">
            <Section label="aye 1x">
                <ArgsTable node={view('ConvictionVoting', 'vote', {vote: {vote: 129, __kind: 'Standard', balance: '2100000000000000000000000'}, pollIndex: 1})} chain={CHAIN_PROPS} />
            </Section>
            <Section label="nay 0x">
                <ArgsTable node={view('ConvictionVoting', 'vote', {vote: {vote: 0, __kind: 'Standard', balance: '5000000000000000000'}, pollIndex: 3})} chain={CHAIN_PROPS} />
            </Section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const aye = within(caseBox(canvasElement, 'aye 1x'))
        for (const text of ['Standard', 'Aye', '1x conviction', '2,100,000', '#1']) await expect(aye.getByText(text, {exact: false})).toBeVisible()

        const nay = within(caseBox(canvasElement, 'nay 0x'))
        for (const text of ['Standard', 'Nay', '0x conviction', '5', '#3']) await expect(nay.getAllByText(text, {exact: false})[0]).toBeVisible()

        fitsTables(canvasElement)
    },
}

export const DecisionStartedTally = eventStory(
    'Referenda',
    'DecisionStarted',
    {index: 0, tally: {ayes: '7519568000000000000000000', nays: '0', support: '3273568000000000000000000'}, track: 32, proposal: {value: SPEND, __kind: 'Inline'}},
    ['Big Spender', '7,519,568', '3,273,568']
)

export const DispatchErrors: Story = (() => {
    const moduleDoc = describeError({value: {error: '0x0a000000', index: 21}, __kind: 'Module'}, SPEC)!
    const embedded = describeEvent({
        pallet: 'System',
        method: 'ExtrinsicFailed',
        args: {dispatchInfo: {class: {__kind: 'Normal'}, weight: {refTime: '1178652000', proofSize: '219984'}, paysFee: {__kind: 'Yes'}}, dispatchError: {value: {error: '0x01000000', index: 20}, __kind: 'Module'}},
        specVersion: SPEC,
    })!
    const badOrigin = describeError({__kind: 'BadOrigin'}, SPEC)!
    const tokenErr = describeError({__kind: 'Token', value: {__kind: 'FundsUnavailable'}}, SPEC)!

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="module with docs">
                    <ArgsTable node={moduleDoc} chain={CHAIN_PROPS} />
                </Section>
                <Section label="embedded in ExtrinsicFailed">
                    <ArgsTable node={embedded} chain={CHAIN_PROPS} />
                </Section>
                <Section label="unit variant">
                    <ArgsTable node={badOrigin} chain={CHAIN_PROPS} />
                </Section>
                <Section label="nested variant">
                    <ArgsTable node={tokenErr} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            const docBox = within(caseBox(canvasElement, 'module with docs'))
            await expect(docBox.getByText('Module')).toBeVisible()
            await expect(docBox.getByText('Referenda.NoDeposit')).toBeVisible()
            await expect(docBox.getByText('Docs')).toBeVisible()
            await expect(docBox.getByText('The deposit cannot be refunded since none was made.')).toBeVisible()

            const embBox = within(caseBox(canvasElement, 'embedded in ExtrinsicFailed'))
            await expect(embBox.getByText('Module')).toBeVisible()
            await expect(embBox.getByText('ConvictionVoting.NotVoter')).toBeVisible()
            expect(embBox.queryByText('Docs')).toBeNull()

            const unitEl = caseBox(canvasElement, 'unit variant')
            await expect(within(unitEl).getByText('BadOrigin')).toBeVisible()
            expect(within(unitEl).queryByText('Docs')).toBeNull()
            expect(unitEl.querySelector('[data-slot=args-table] > .flex')).not.toBeNull()

            const nestedEl = caseBox(canvasElement, 'nested variant')
            await expect(within(nestedEl).getByText('Token')).toBeVisible()
            await expect(within(nestedEl).getByText('FundsUnavailable')).toBeVisible()
            expect(within(nestedEl).queryByText('Docs')).toBeNull()
            expect(nestedEl.querySelector('[data-slot=args-table] > .flex')).not.toBeNull()

            fitsTables(canvasElement)
        },
    }
})()

// a value reads in the native token and a gas price in gwei, both U256 wei on chain
export const EvmAmountAndGas: Story = {
    ...evmCall,
    play: all(evmCall.play!, async ({canvas}) => {
        await expect(canvas.getByText('2.5')).toBeVisible()
        await expect(canvas.getByText('1,000')).toBeVisible()
        await expect(canvas.getByText('1.5')).toBeVisible()
        expect(canvas.getAllByText('gwei')).toHaveLength(2)
    }),
}

export const Heartbeat = story(
    'ImOnline',
    'heartbeat',
    {
        heartbeat: {blockNumber: 239068, sessionIndex: 3984, validatorsLen: 4, authorityIndex: 1},
        signature: '0xd2fedbc80800ecbde0890c1edb8c3bb33ef68d74a736e071bceb813c335fd86414983ed8b444ece915697864d8a5772b7ddb7883181f3ba4018292ea2db8e085',
    },
    ['#239,068', '3,984', 'validatorsLen']
)

export const IdentityWithEmptyFields: Story = {
    ...emptyFields,
    play: all(emptyFields.play!, ({canvas}) => expect(canvas.getAllByText('—')).toHaveLength(Object.values(INFO).filter(v => v === '0x').length)),
}

export const InlineProposals: Story = {
    render: () => (
        <div className="space-y-4">
            <Section label="decoded call after delay">
                <ArgsTable node={view('Referenda', 'submit', SUBMIT)} chain={CHAIN_PROPS} />
            </Section>
            <Section label="undecodable hex at block">
                <ArgsTable
                    node={view('Referenda', 'submit', {proposal: {value: '0xdeadbeef', __kind: 'Inline'}, proposalOrigin: {value: {__kind: 'SmallSpender'}, __kind: 'Origins'}, enactmentMoment: {value: 100, __kind: 'At'}})}
                    chain={CHAIN_PROPS}
                />
            </Section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const decoded = within(caseBox(canvasElement, 'decoded call after delay'))
        for (const text of ['Origins', 'BigSpender', 'Inline', 'Treasury.spend', '10,000,000', '#138,698', 'After', '8,640 blocks']) {
            await expect(decoded.getAllByText(text, {exact: false})[0]).toBeVisible()
        }

        const raw = within(caseBox(canvasElement, 'undecodable hex at block'))
        await expect(raw.getByText('0xdeadbeef')).toBeVisible()
        await expect(raw.getByText('SmallSpender')).toBeVisible()
        await expect(raw.getByText('At')).toBeVisible()
        await expect(raw.getByRole('link', {name: '#100'})).toHaveAttribute('href', '/block/100')

        fitsTables(canvasElement)
    },
}

export const InlineTextRemarks: Story = (() => {
    const singleRow = callView('System', 'remark', {remark: textHex(REMARK_TEXT)})
    const multiRow = callView('System', 'remark', {remark: textHex(REMARK_LINES)})
    const limitRow = callView('System', 'remark', {remark: textHex(AT_LIMIT)})

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="single line">
                    <ArgsView node={singleRow.view} raw={singleRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="multiline">
                    <ArgsView node={multiRow.view} raw={multiRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="at 4,096 byte limit">
                    <ArgsView node={limitRow.view} raw={limitRow.args} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement, userEvent}) => {
            const singleBox = caseBox(canvasElement, 'single line')
            await expect(within(singleBox).getByText(REMARK_TEXT)).toBeVisible()
            await expect(within(singleBox).getByText('14 bytes · UTF-8')).toBeVisible()
            await expect(within(singleBox).getByText(hexHash(textHex(REMARK_TEXT)))).toBeVisible()
            await expect(within(singleBox).getByRole('button', {name: 'View'})).toBeVisible()
            expect(within(singleBox).queryByRole('link', {name: 'download'})).toBeNull()
            await openTab(singleBox, 'JSON', userEvent)
            expect(singleBox.textContent).toContain('(14 bytes)')
            expect(singleBox.textContent).not.toContain(textHex(REMARK_TEXT))
            await openTab(singleBox, 'Table', userEvent)

            const multiBox = caseBox(canvasElement, 'multiline')
            await expect(within(multiBox).getByText(REMARK_LINES, {normalizer: s => s})).toBeVisible()
            await expect(within(multiBox).getByText('29 bytes · UTF-8')).toBeVisible()
            await expect(within(multiBox).getByText(hexHash(textHex(REMARK_LINES)))).toBeVisible()

            const limitBox = caseBox(canvasElement, 'at 4,096 byte limit')
            await expect(within(limitBox).getByText(AT_LIMIT)).toBeVisible()
            await expect(within(limitBox).getByText('4,096 bytes · UTF-8')).toBeVisible()
            expect(within(limitBox).queryByText(/truncated/)).toBeNull()

            fitsTables(canvasElement)
        },
    }
})()

export const Judgement = story(
    'Identity',
    'provide_judgement',
    {target: ID(BOB), identity: '0x9b6631f9a572f30c3b92ce65103a20f066b5fa7fe38b8c0addce4b874f695710', regIndex: 0, judgement: {__kind: 'Reasonable'}},
    ['Reasonable', '0x9b6631f9a572f30c3b92ce65103a20f066b5fa7fe38b8c0addce4b874f695710']
)

export const ListLayouts: Story = (() => {
    const authAddr = '0x1111111111111111111111111111111111111111'
    const sigR = hashOf('sig-r', 1)
    const sigS = hashOf('sig-s', 1)
    const structList = view('EVM', 'call', {
        ...EVM_CALL_BASE,
        authorizationList: [{chainId: 32026, address: authAddr, nonce: '7', signature: {oddYParity: true, r: sigR, s: sigS}}],
    })
    const singleCol = view('Multisig', 'as_multi_threshold_1', {otherSignatories: [ALICE, BOB], call: REMARK}, true)

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="composite struct list">
                    <ArgsTable node={structList} chain={CHAIN_PROPS} />
                </Section>
                <Section label="single column list">
                    <ArgsTable node={singleCol} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            const structBox = caseBox(canvasElement, 'composite struct list')
            const authTable = structBox.querySelector('table')!
            expect([...authTable.querySelectorAll('thead th')].map(th => th.textContent)).toEqual(['#', 'chainId', 'address', 'nonce', 'signature'])
            for (const text of ['32,026', authAddr, '7', 'oddYParity', 'true', sigR, sigS]) {
                await expect(within(authTable).getByText(text)).toBeVisible()
            }

            const singleBox = caseBox(canvasElement, 'single column list')
            const sigTable = singleBox.querySelector('table')!
            expect([...sigTable.querySelectorAll('thead th')].map(th => th.textContent)).toEqual(['#', 'AccountId32'])
            await expect(within(sigTable).getByRole('link', {name: shortAddr(ss58Encode(ALICE, CHAIN_PROPS.ss58))})).toBeVisible()
            await expect(within(sigTable).getByRole('link', {name: shortAddr(ss58Encode(BOB, CHAIN_PROPS.ss58))})).toBeVisible()

            fitsTables(canvasElement)
        },
    }
})()

export const MarkedPreimageHash: Story = (() => {
    const textNode = markedLookup(TEXT)
    const proposalNode = markedLookup({kind: 'proposal', referendum: 3, title: 'Fund the DEX', calls: [{address: [], pallet: 'Treasury', method: 'spend', args: {}, view: GRANT}]})
    const emptyProposalNode = markedLookup({kind: 'proposal', referendum: 8, title: null, calls: []})

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="text preimage">
                    <ArgsTable node={textNode} chain={CHAIN_PROPS} />
                </Section>
                <Section label="proposal with calls">
                    <ArgsTable node={proposalNode} chain={CHAIN_PROPS} />
                </Section>
                <Section label="untitled empty proposal">
                    <ArgsTable node={emptyProposalNode} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement, userEvent}) => {
            const textBox = caseBox(canvasElement, 'text preimage')
            await expect(within(textBox).getByRole('link', {name: 'Referendum #0'})).toHaveAttribute('href', '/referendum/0?tab=text')
            await expect(within(textBox).getByText('text of', {exact: false})).toBeVisible()
            await expect(within(textBox).getByText('Creation of the first DEX liquidity pool', {exact: false})).toBeVisible()
            expect(textBox.querySelector('[data-slot=collapsible-content]')).toBeNull()
            expect(within(textBox).queryByText('This proposal creates the first DEX liquidity pool for NUMN.')).toBeNull()
            await userEvent.click(textBox.querySelector<HTMLElement>('[data-slot=collapsible-trigger]')!)
            await expect(within(textBox).getByText('This proposal creates the first DEX liquidity pool for NUMN.', {exact: false})).toBeVisible()

            const propBox = caseBox(canvasElement, 'proposal with calls')
            await expect(within(propBox).getByRole('link', {name: 'Referendum #3'})).toHaveAttribute('href', '/referendum/3?tab=call')
            await expect(within(propBox).getByText('proposal of', {exact: false})).toBeVisible()
            await expect(within(propBox).getByText('Fund the DEX', {exact: false})).toBeVisible()
            expect(propBox.querySelector('[data-slot=collapsible-content]')).toBeNull()
            expect(within(propBox).queryByText('Treasury.spend')).toBeNull()
            await userEvent.click(propBox.querySelector<HTMLElement>('[data-slot=collapsible-trigger]')!)
            await expect(within(propBox).getByText('Treasury.spend')).toBeVisible()
            await expect(within(propBox).getByText('10,000,000', {exact: false})).toBeVisible()

            const emptyBox = caseBox(canvasElement, 'untitled empty proposal')
            await expect(within(emptyBox).getByRole('link', {name: 'Referendum #8'})).toHaveAttribute('href', '/referendum/8?tab=call')
            await expect(within(emptyBox).getByText('proposal of', {exact: false})).toBeVisible()
            expect(emptyBox.querySelector('[data-slot=collapsible] > div')!.textContent).not.toContain('·')
            expect(emptyBox.querySelector('[data-slot=collapsible-content]')).toBeNull()
            await userEvent.click(emptyBox.querySelector<HTMLElement>('[data-slot=collapsible-trigger]')!)
            await expect(within(emptyBox.querySelector<HTMLElement>('[data-slot=collapsible-content]')!).getByText('—')).toBeVisible()

            fitsTables(canvasElement)
        },
    }
})()

// columns narrower than the args, triggering the nested, tagged and plain stacking breakpoints
export const Narrow: Story = {
    render: () => (
        <div className="space-y-4">
            <Section label="18rem nested and tagged stack">
                <div className="max-w-72">
                    <ArgsTable node={view('Referenda', 'submit', SUBMIT)} chain={CHAIN_PROPS} />
                </div>
            </Section>
            <Section label="11rem plain rows stack">
                <div className="max-w-44">
                    <ArgsTable node={view('BaseFee', 'set_elasticity', {elasticity: 125000})} chain={CHAIN_PROPS} />
                </div>
            </Section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const med = within(caseBox(canvasElement, '18rem nested and tagged stack'))
        for (const text of ['Origins', 'BigSpender', 'Inline', 'Treasury.spend', '10,000,000', '#138,698', 'After', '8,640 blocks']) {
            await expect(med.getAllByText(text, {exact: false})[0]).toBeVisible()
        }
        const originKey = med.getByText('proposalOrigin')
        const originVal = med.getByText('Origins')
        expect(originVal.getBoundingClientRect().top).toBeGreaterThanOrEqual(originKey.getBoundingClientRect().bottom - 1)

        const tiny = within(caseBox(canvasElement, '11rem plain rows stack'))
        const key = tiny.getByText('elasticity')
        const val = tiny.getByText('12.50%')
        await expect(key).toBeVisible()
        await expect(val).toBeVisible()
        expect(val.getBoundingClientRect().top).toBeGreaterThanOrEqual(key.getBoundingClientRect().bottom - 1)

        fitsTables(canvasElement)
    },
}

export const NestedCalls: Story = {
    render: () => (
        <div className="space-y-4">
            <Section label="batch inline">
                <ArgsTable
                    node={view('Utility', 'batch_all', {
                        calls: [
                            {__kind: 'Balances', value: {__kind: 'transfer_keep_alive', dest: ID(ALICE), value: '1000000000000000000'}},
                            {__kind: 'Balances', value: {__kind: 'transfer_keep_alive', dest: ID(BOB), value: '2000000000000000000'}},
                        ],
                    })}
                    chain={CHAIN_PROPS}
                />
            </Section>
            <Section label="batch listed below">
                <ArgsTable node={view('Utility', 'batch_all', {calls: [{__kind: 'Balances', value: {__kind: 'transfer_keep_alive', dest: ID(ALICE), value: '1'}}]}, true)} chain={CHAIN_PROPS} />
            </Section>
            <Section label="proxy listed below">
                <ArgsTable
                    node={view('Proxy', 'proxy', {real: ID(BOB), forceProxyType: null, call: {__kind: 'Balances', value: {__kind: 'transfer_keep_alive', dest: ID(ALICE), value: '1'}}}, true)}
                    chain={CHAIN_PROPS}
                />
            </Section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const inline = within(caseBox(canvasElement, 'batch inline'))
        expect(inline.getAllByText('Balances.transfer_keep_alive')).toHaveLength(2)

        const batchListed = within(caseBox(canvasElement, 'batch listed below'))
        await expect(batchListed.getByText('1 call', {exact: false})).toBeVisible()
        await expect(batchListed.getByText('listed below', {exact: false})).toBeVisible()

        const proxyListed = within(caseBox(canvasElement, 'proxy listed below'))
        await expect(proxyListed.getByText('Balances.transfer_keep_alive', {exact: false})).toBeVisible()
        await expect(proxyListed.getByText('listed below', {exact: false})).toBeVisible()
        await expect(proxyListed.getByText('forceProxyType')).toBeVisible()
        await expect(proxyListed.getByText('—')).toBeVisible()

        fitsTables(canvasElement)
    },
}

// a table nested in a row takes its columns from the outer one across both short and long keys
export const NestedKeysAligned: Story = {
    render: () => (
        <div className="space-y-4">
            <Section label="short keys">
                <ArgsTable
                    node={describeEvent({
                        pallet: 'Referenda',
                        method: 'DecisionStarted',
                        args: {index: 0, tally: {ayes: '7519568000000000000000000', nays: '0', support: '3273568000000000000000000'}, track: 32, proposal: {value: SPEND, __kind: 'Inline'}},
                        specVersion: SPEC,
                    })!}
                    chain={CHAIN_PROPS}
                />
            </Section>
            <Section label="long keys">
                <ArgsTable node={view('Referenda', 'submit', SUBMIT)} chain={CHAIN_PROPS} />
            </Section>
        </div>
    ),
    play: async ({canvasElement}) => {
        expectColumnsAligned(caseBox(canvasElement, 'short keys').querySelector<HTMLElement>('[data-slot=args-table]')!)
        expectColumnsAligned(caseBox(canvasElement, 'long keys').querySelector<HTMLElement>('[data-slot=args-table]')!)
        fitsTables(canvasElement)
    },
}

export const NotePreimageByteSizes: Story = (() => {
    const emptyRow = callView('Preimage', 'note_preimage', {bytes: '0x'})
    const oneRow = callView('Preimage', 'note_preimage', {bytes: ONE_BYTE})
    const nineRow = callView('Preimage', 'note_preimage', {bytes: NINE_BYTES})
    const tenRow = callView('Preimage', 'note_preimage', {bytes: TEN_BYTES})
    const wasmRow = callView('Preimage', 'note_preimage', {bytes: WASM})

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="0 bytes">
                    <ArgsView node={emptyRow.view} raw={emptyRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="1 byte">
                    <ArgsView node={oneRow.view} raw={oneRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="9 bytes">
                    <ArgsView node={nineRow.view} raw={nineRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="10 bytes">
                    <ArgsView node={tenRow.view} raw={tenRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="1,000,000 bytes">
                    <ArgsView node={wasmRow.view} raw={wasmRow.args} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement, userEvent}) => {
            const emptyBox = caseBox(canvasElement, '0 bytes')
            await expect(within(emptyBox).getByText('—')).toBeVisible()
            await openTab(emptyBox, 'JSON', userEvent)
            expect(emptyBox.textContent).toContain('0x (0 bytes)')
            await openTab(emptyBox, 'Table', userEvent)

            const oneBox = caseBox(canvasElement, '1 byte')
            await expect(within(oneBox).getByText(`${ONE_BYTE} (1 byte)`)).toBeVisible()

            const nineBox = caseBox(canvasElement, '9 bytes')
            await expect(within(nineBox).getByText(`${NINE_BYTES} (9 bytes)`)).toBeVisible()
            await openTab(nineBox, 'JSON', userEvent)
            expect(nineBox.textContent).toContain(`${NINE_BYTES} (9 bytes)`)
            await openTab(nineBox, 'Table', userEvent)

            const tenBox = caseBox(canvasElement, '10 bytes')
            const tenSummary = `${TEN_BYTES.slice(0, 10)}…${TEN_BYTES.slice(-8)} (10 bytes)`
            await expect(within(tenBox).getByText(tenSummary)).toBeVisible()
            expect(tenBox.textContent).not.toContain(TEN_BYTES)
            await openTab(tenBox, 'JSON', userEvent)
            expect(tenBox.textContent).toContain(tenSummary)
            expect(tenBox.textContent).not.toContain(TEN_BYTES)
            await openTab(tenBox, 'Table', userEvent)

            const wasmBox = caseBox(canvasElement, '1,000,000 bytes')
            const wasmSummary = `${WASM.slice(0, 10)}…${WASM.slice(-8)} (1,000,000 bytes)`
            await expect(within(wasmBox).getByText(wasmSummary)).toBeVisible()
            expect(wasmBox.textContent).not.toContain(WASM.slice(0, 64))
            await openTab(wasmBox, 'JSON', userEvent)
            await waitFor(() => expect(within(wasmBox).getByText(new RegExp(wasmSummary.replace(/[()]/g, '\\$&')))).toBeVisible())
            expect(wasmBox.textContent).not.toContain(WASM.slice(0, 64))
            await openTab(wasmBox, 'Table', userEvent)

            fitsTables(canvasElement)
        },
    }
})()

export const NotedPreimageHashes: Story = (() => {
    const uses: Use[] = [
        {kind: 'call', index: 1, title: null, at: 50},
        {kind: 'text', index: 2, title: 'First', at: 100},
        {kind: 'text', index: 4, title: 'Second', at: 150},
    ]
    const notes = [
        {height: 80, extrinsic: '0000000080-abcde-000001'},
        {height: 100, extrinsic: '0000000100-abcde-000002'},
        {height: 200, extrinsic: '0000000200-abcde-000003'},
    ]
    const paired = notedLines(uses, notes)

    const never = unnoteWith({lines: notedLines([], []), content: null})
    const extrinsicOnly = unnoteWith({
        lines: notedLines([], [{height: 100, extrinsic: '0000000100-abcde-000001'}]),
        content: describeNotedBytes({id: 'call', bytes: '0x00ff10', specVersion: SPEC}),
    })
    const multiText = unnoteWith({
        lines: paired,
        content: describeNotedBytes({id: 'call', bytes: PROPOSAL_TEXT, specVersion: SPEC}),
    })
    const callBytes = encodedCall({__kind: 'Balances', value: {__kind: 'transfer_keep_alive', dest: ID(ALICE), value: 1000000000000000000n}})
    const untitledCall = unnoteWith({
        lines: notedLines([{kind: 'call', index: 6, title: null, at: 100}], []),
        content: describeNotedBytes({id: 'call', bytes: callBytes, specVersion: SPEC}),
    })

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="never noted">
                    <ArgsTable node={never} chain={CHAIN_PROPS} />
                </Section>
                <Section label="extrinsic only with binary">
                    <ArgsTable node={extrinsicOnly} chain={CHAIN_PROPS} />
                </Section>
                <Section label="paired referenda and notes with text">
                    <ArgsTable node={multiText} chain={CHAIN_PROPS} />
                </Section>
                <Section label="untitled call without extrinsic">
                    <ArgsTable node={untitledCall} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            expect(paired.map(l => [l.referendum?.index, l.extrinsic])).toEqual([
                [1, undefined],
                [2, '0000000100-abcde-000002'],
                [4, '0000000100-abcde-000002'],
                [undefined, '0000000080-abcde-000001'],
                [undefined, '0000000200-abcde-000003'],
            ])

            const neverBox = caseBox(canvasElement, 'never noted')
            await expect(within(neverBox).getByText(OLD_TEXT)).toBeVisible()
            await expect(within(neverBox).getByRole('button', {name: 'copy'})).toBeVisible()
            expect(within(neverBox).queryByText('noted in', {exact: false})).toBeNull()
            expect(neverBox.querySelector('[data-slot=collapsible-trigger]')).toBeNull()

            const extBox = caseBox(canvasElement, 'extrinsic only with binary')
            await expect(within(extBox).getByText(OLD_TEXT)).toBeVisible()
            await expect(within(extBox).getByRole('button', {name: 'copy'})).toBeVisible()
            await expect(within(extBox).getByText('noted in', {exact: false})).toBeVisible()
            await expect(within(extBox).getByRole('link', {name: '100-1'})).toHaveAttribute('href', '/extrinsic/100-1')
            await expect(within(extBox).getByText('0x00ff10 (3 bytes)')).toBeVisible()
            expect(within(extBox).queryByText(/^hash 0x/)).toBeNull()
            expect(extBox.querySelector('[data-slot=collapsible-trigger]')).toBeNull()

            const textBox = caseBox(canvasElement, 'paired referenda and notes with text')
            await expect(within(textBox).getByText(OLD_TEXT)).toBeVisible()
            await expect(within(textBox).getByRole('button', {name: 'copy'})).toBeVisible()
            await expect(within(textBox).getByRole('link', {name: 'Referendum #1'})).toHaveAttribute('href', '/referendum/1?tab=call')
            await expect(within(textBox).getByRole('link', {name: 'Referendum #2'})).toHaveAttribute('href', '/referendum/2?tab=text')
            await expect(within(textBox).getByRole('link', {name: 'Referendum #4'})).toHaveAttribute('href', '/referendum/4?tab=text')
            expect(within(textBox).getAllByRole('link', {name: '100-2'})).toHaveLength(2)
            await expect(within(textBox).getByRole('link', {name: '80-1'})).toHaveAttribute('href', '/extrinsic/80-1')
            await expect(within(textBox).getByRole('link', {name: '200-3'})).toHaveAttribute('href', '/extrinsic/200-3')
            await expect(within(textBox).getByText('Creation of the first DEX liquidity pool', {exact: false})).toBeVisible()
            await expect(within(textBox).getByText('UTF-8')).toBeVisible()
            expect(within(textBox).queryByText(/^hash 0x/)).toBeNull()
            expect(textBox.querySelector('[data-slot=collapsible-trigger]')).toBeNull()

            const callBox = caseBox(canvasElement, 'untitled call without extrinsic')
            await expect(within(callBox).getByText(OLD_TEXT)).toBeVisible()
            await expect(within(callBox).getByRole('button', {name: 'copy'})).toBeVisible()
            const refLink = within(callBox).getByRole('link', {name: 'Referendum #6'})
            await expect(refLink).toHaveAttribute('href', '/referendum/6?tab=call')
            expect(refLink.parentElement!.textContent).toBe('call of Referendum #6')
            expect(within(callBox).queryByText('noted in', {exact: false})).toBeNull()
            await expect(within(callBox).getByText('Balances.transfer_keep_alive')).toBeVisible()
            await expect(within(callBox).getByText('1')).toBeVisible()
            expect(within(callBox).queryByText(/^hash 0x/)).toBeNull()

            fitsTables(canvasElement)
        },
    }
})()

export const PreimageDecodedContent: Story = (() => {
    const shortTextRow = callView('Preimage', 'note_preimage', {bytes: SHORT_TEXT})
    const longTextHex = textHex(SPLIT_LONG_TEXT)
    const longTextRow = callView('Preimage', 'note_preimage', {bytes: longTextHex})
    const singleCallBytes = encodedCall({__kind: 'Prime', value: {__kind: 'upgrade', code: `0x${'cd'.repeat(32)}`}})
    const singleCallRow = callView('Preimage', 'note_preimage', {bytes: singleCallBytes})
    const batchCallBytes = encodedCall({
        __kind: 'Utility',
        value: {
            __kind: 'batch_all',
            calls: [
                {__kind: 'System', value: {__kind: 'remark', remark: textHex('first')}},
                {__kind: 'System', value: {__kind: 'remark', remark: textHex('second')}},
            ],
        },
    })
    const batchCallRow = callView('Preimage', 'note_preimage', {bytes: batchCallBytes})

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="short text">
                    <ArgsView node={shortTextRow.view} raw={shortTextRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="truncated text">
                    <ArgsView node={longTextRow.view} raw={longTextRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="single call">
                    <ArgsView node={singleCallRow.view} raw={singleCallRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="batched calls">
                    <ArgsView node={batchCallRow.view} raw={batchCallRow.args} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement, userEvent}) => {
            const shortBox = caseBox(canvasElement, 'short text')
            await expect(within(shortBox).getByText('A short preimage')).toBeVisible()
            await expect(within(shortBox).getByText(`${SHORT_TEXT.slice(0, 10)}…${SHORT_TEXT.slice(-8)} (16 bytes)`)).toBeVisible()
            await expect(within(shortBox).getByText('UTF-8')).toBeVisible()
            await expect(within(shortBox).getByText(hexHash(SHORT_TEXT))).toBeVisible()
            await expect(within(shortBox).getByRole('link', {name: 'download'})).toBeVisible()
            await openTab(shortBox, 'JSON', userEvent)
            expect(shortBox.textContent).toContain('(16 bytes)')
            expect(shortBox.textContent).not.toContain(SHORT_TEXT)
            await openTab(shortBox, 'Table', userEvent)

            const longBox = caseBox(canvasElement, 'truncated text')
            await expect(within(longBox).getByText('UTF-8 (truncated)')).toBeVisible()
            expect(longBox.textContent).toContain(`${SPLIT_LONG_PREVIEW}…`)
            expect(longBox.textContent).not.toContain('\uFFFD')
            expect(nodesOf([longTextRow.view], 'text')[0].full).toBe(`/api/bytes?call=call&hash=${hexHash(longTextHex)}`)

            const singleBox = caseBox(canvasElement, 'single call')
            await expect(within(singleBox).getByText('Prime.upgrade')).toBeVisible()
            await expect(within(singleBox).getByText('0xcdcdcdcd…cdcdcdcd (32 bytes)')).toBeVisible()
            await expect(within(singleBox).getByText(hexHash(singleCallBytes))).toBeVisible()

            const batchBox = caseBox(canvasElement, 'batched calls')
            await expect(within(batchBox).getByText('Utility.batch_all')).toBeVisible()
            expect(within(batchBox).getAllByText('System.remark')).toHaveLength(2)
            await expect(within(batchBox).getByText(hexHash(batchCallBytes))).toBeVisible()

            fitsTables(canvasElement)
        },
    }
})()

// a runtime's code shows only its ends and size, whatever its length
export const PrimeUpgrade: Story = {
    ...inCallTree('Prime', 'upgrade', {code: SHORT_CODE}),
    play: async ({canvas, canvasElement, userEvent}) => {
        await expect(canvas.getByText(`${SHORT_CODE.slice(0, 10)}…${SHORT_CODE.slice(-8)} (32 bytes)`)).toBeVisible()
        await expect(canvas.getByText(hexHash(SHORT_CODE))).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'download'})).toBeVisible()
        expect(canvasElement.textContent).not.toContain(SHORT_CODE)
        await openTab(canvasElement, 'JSON', userEvent)
        expect(canvasElement.textContent).toContain('(32 bytes)')
        expect(canvasElement.textContent).not.toContain(SHORT_CODE)
        await openTab(canvasElement, 'Table', userEvent)
        fitsTables(canvasElement)
    },
}

export const ReferendumLinks: Story = (() => {
    const titledNode = view('ConvictionVoting', 'remove_vote', {class: 32, index: 0})
    nodesOf([titledNode], 'referendum')[0].title = DEX

    const untitledNode = view('ConvictionVoting', 'remove_vote', {class: 32, index: 5})
    nodesOf([untitledNode], 'referendum')[0].title = null

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="titled">
                    <ArgsTable node={titledNode} chain={CHAIN_PROPS} />
                </Section>
                <Section label="untitled">
                    <ArgsTable node={untitledNode} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            const titledBox = within(caseBox(canvasElement, 'titled'))
            await expect(titledBox.getByRole('link', {name: /#0\s*·\s*Creation of Numen’s First DEX Liquidity Pool/})).toHaveAttribute('href', '/referendum/0')

            const untitledBox = within(caseBox(canvasElement, 'untitled'))
            await expect(untitledBox.getByRole('link', {name: '#5'})).toHaveAttribute('href', '/referendum/5')
            expect(untitledBox.queryByText('·', {exact: false})).toBeNull()

            fitsTables(canvasElement)
        },
    }
})()

export const RegistrarSeats: Story = (() => {
    const named = view('Identity', 'request_judgement', {regIndex: 0, maxFee: '1000000000000000000'})
    nodesOf([named], 'registrar')[0].account = PEOPLE[0]

    const retired = view('Identity', 'request_judgement', {regIndex: 3, maxFee: '1000000000000000000'})
    nodesOf([retired], 'registrar')[0].account = null

    const unknown = view('Identity', 'request_judgement', {regIndex: 1, maxFee: '1000000000000000000'})

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="named identity">
                    <ArgsTable node={named} chain={CHAIN_PROPS} />
                </Section>
                <Section label="retired">
                    <ArgsTable node={retired} chain={CHAIN_PROPS} />
                </Section>
                <Section label="unknown">
                    <ArgsTable node={unknown} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            const namedBox = within(caseBox(canvasElement, 'named identity'))
            await expect(namedBox.getByText('#0')).toBeVisible()
            await expect(namedBox.getByText('Polaris Guild')).toBeVisible()

            const retiredBox = within(caseBox(canvasElement, 'retired'))
            await expect(retiredBox.getByText('#3')).toBeVisible()
            await expect(retiredBox.getByText('Retired')).toBeVisible()

            const unknownBox = within(caseBox(canvasElement, 'unknown'))
            await expect(unknownBox.getByText('#1')).toBeVisible()
            expect(unknownBox.queryByText('Retired')).toBeNull()
            expect(unknownBox.queryByRole('link')).toBeNull()

            fitsTables(canvasElement)
        },
    }
})()

// the dialog opens on raw text and renders it as markdown on request, its header on one line
export const RemarkLongMarkdown: Story = {
    ...remark(textHex(LONG_MARKDOWN)),
    play: async ({canvas, canvasElement, userEvent}) => {
        fitsTables(canvasElement)
        await userEvent.click(canvas.getByRole('button', {name: 'View'}))
        const dialog = within(canvasElement.ownerDocument.body).getByRole('dialog')
        const panel = within(dialog)
        await waitFor(() => expect(dialog.textContent).toContain('**2,000,000 NUMN**'))
        expect(panel.queryByRole('heading', {level: 1})).toBeNull()
        await waitFor(() => {
            const centers = [panel.getByRole('heading', {name: 'Text'}), panel.getByRole('tablist'), panel.getByRole('button', {name: 'Close'})].map(centerY)
            expect(centers[1]).toBeCloseTo(centers[0], 0)
            expect(centers[2]).toBeCloseTo(centers[0], 0)
        })
        await userEvent.click(panel.getByRole('tab', {name: 'Markdown'}))
        await waitFor(() => expect(panel.getByRole('heading', {level: 1, name: 'Marketing budget'})).toBeVisible())
        await waitFor(() => expect(dialog.textContent).not.toContain('**'))
    },
}

// past 4,096 bytes it trims incomplete trailing UTF-8 codepoints and fetches the full text on open
export const RemarkLongText: Story = {
    ...remark(textHex(SPLIT_LONG_TEXT)),
    parameters: {msw: bytesApi(SPLIT_LONG_TEXT)},
    play: async ({canvas, canvasElement, userEvent}) => {
        await expect(canvas.getByText('4,097 bytes · UTF-8 (truncated)')).toBeVisible()
        expect(canvasElement.textContent).toContain(`${SPLIT_LONG_PREVIEW}…`)
        expect(canvasElement.textContent).not.toContain('\uFFFD')
        expect(canvasElement.textContent).not.toContain(SPLIT_LONG_TEXT)
        fitsTables(canvasElement)
        await userEvent.click(canvas.getByRole('button', {name: 'View'}))
        const dialog = within(canvasElement.ownerDocument.body).getByRole('dialog')
        await waitFor(() => expect(dialog.textContent).toContain(SPLIT_LONG_TEXT))
        expect(dialog.textContent).not.toContain('(truncated)')
    },
}

export const RemarkLongTextLoadFailed: Story = {
    ...remark(textHex(SPLIT_LONG_TEXT)),
    parameters: {msw: [http.get('*/api/bytes', () => new HttpResponse(null, {status: 404}))]},
    play: async ({canvas, canvasElement, userEvent}) => {
        fitsTables(canvasElement)
        await userEvent.click(canvas.getByRole('button', {name: 'View'}))
        const dialog = within(canvasElement.ownerDocument.body).getByRole('dialog')
        const panel = within(dialog)
        await waitFor(() => expect(panel.getByText('Could not load the full text')).toBeVisible())
        const markdownTab = panel.getByRole('tab', {name: 'Markdown'})
        await userEvent.click(markdownTab)
        await expect(markdownTab).toHaveAttribute('aria-selected', 'true')
        await waitFor(() => expect(panel.getByText('Could not load the full text')).toBeVisible())
    },
}

export const RemarkLongTextLoading: Story = {
    ...remark(textHex(SPLIT_LONG_TEXT)),
    parameters: {msw: [http.get('*/api/bytes', () => new Promise(() => {}))]},
    play: async ({canvas, canvasElement, userEvent}) => {
        fitsTables(canvasElement)
        await userEvent.click(canvas.getByRole('button', {name: 'View'}))
        const dialog = within(canvasElement.ownerDocument.body).getByRole('dialog')
        const panel = within(dialog)
        await waitFor(() => expect(panel.getByText('Loading…')).toBeVisible())
        const markdownTab = panel.getByRole('tab', {name: 'Markdown'})
        await userEvent.click(markdownTab)
        await expect(markdownTab).toHaveAttribute('aria-selected', 'true')
        await waitFor(() => expect(panel.getByText('Loading…')).toBeVisible())
    },
}

export const SchedulerTask: Story = (() => {
    const taskId = hashOf('task', 1)
    const okNode = describeEvent({pallet: 'Scheduler', method: 'Dispatched', args: {task: [16812, 0], id: null, result: {__kind: 'Ok'}}, specVersion: SPEC})!
    const errNode = describeEvent({
        pallet: 'Scheduler',
        method: 'Dispatched',
        args: {task: [16813, 2], id: taskId, result: {__kind: 'Err', value: {__kind: 'Module', value: {index: 21, error: '0x0a000000'}}}},
        specVersion: SPEC,
    })!

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="succeeded without id">
                    <ArgsTable node={okNode} chain={CHAIN_PROPS} />
                </Section>
                <Section label="failed with id">
                    <ArgsTable node={errNode} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            const ok = within(caseBox(canvasElement, 'succeeded without id'))
            await expect(ok.getByRole('link', {name: '#16,812'})).toHaveAttribute('href', '/block/16812')
            await expect(ok.getByText('index')).toBeVisible()
            await expect(ok.getByText('—')).toBeVisible()
            await expect(ok.getByText('Ok')).toBeVisible()

            const err = within(caseBox(canvasElement, 'failed with id'))
            await expect(err.getByRole('link', {name: '#16,813'})).toHaveAttribute('href', '/block/16813')
            await expect(err.getByText(taskId)).toBeVisible()
            await expect(err.getByText('Err')).toBeVisible()
            await expect(err.getByText('Module')).toBeVisible()
            await expect(err.getByText('Referenda.NoDeposit')).toBeVisible()

            fitsTables(canvasElement)
        },
    }
})()

export const SetCode: Story = (() => {
    const binaryRow = callView('System', 'set_code', {code: BIG_CODE})
    const asciiRow = callView('System', 'set_code', {code: ASCII_CODE})

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="binary wasm">
                    <ArgsView node={binaryRow.view} raw={binaryRow.args} chain={CHAIN_PROPS} />
                </Section>
                <Section label="printable ascii stays hex">
                    <ArgsView node={asciiRow.view} raw={asciiRow.args} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement, userEvent}) => {
            const binBox = caseBox(canvasElement, 'binary wasm')
            await expect(within(binBox).getByText('0xcdcdcdcd…cdcdcdcd (20,000 bytes)')).toBeVisible()
            await expect(within(binBox).getByText(hexHash(BIG_CODE))).toBeVisible()
            await expect(within(binBox).getByRole('link', {name: 'download'})).toHaveAttribute('href', `/api/bytes?call=call&hash=${hexHash(BIG_CODE)}`)
            expect(binBox.textContent).not.toContain(BIG_CODE.slice(0, 64))
            await openTab(binBox, 'JSON', userEvent)
            expect(binBox.textContent).toContain('(20,000 bytes)')
            expect(binBox.textContent).not.toContain(BIG_CODE.slice(0, 64))
            await openTab(binBox, 'Table', userEvent)

            const asciiBox = caseBox(canvasElement, 'printable ascii stays hex')
            await expect(within(asciiBox).getByText(`${ASCII_CODE.slice(0, 10)}…${ASCII_CODE.slice(-8)} (16 bytes)`)).toBeVisible()
            expect(within(asciiBox).queryByText('UTF-8', {exact: false})).toBeNull()
            expect(within(asciiBox).queryByText('plain ascii code')).toBeNull()
            expect(within(asciiBox).queryByRole('button', {name: 'View'})).toBeNull()
            await expect(within(asciiBox).getByRole('link', {name: 'download'})).toBeVisible()

            fitsTables(canvasElement)
        },
    }
})()

export const SetMetadata: Story = (() => {
    const cleared = view('Referenda', 'set_metadata', {index: 9, maybeHash: null})
    const hashOnly = view('Referenda', 'set_metadata', {index: 9, maybeHash: OLD_TEXT})
    const notedHash = view('Referenda', 'set_metadata', {index: 9, maybeHash: OLD_TEXT})
    nodesOf([notedHash], 'hex')[0].noted = {
        lines: [{referendum: {kind: 'text', index: 9, title: 'DEX pool title'}, extrinsic: '0000000100-abcde-000001'}],
        content: describeNotedBytes({id: 'call', bytes: PROPOSAL_TEXT, specVersion: SPEC}),
    }

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="cleared">
                    <ArgsTable node={cleared} chain={CHAIN_PROPS} />
                </Section>
                <Section label="hash without note">
                    <ArgsTable node={hashOnly} chain={CHAIN_PROPS} />
                </Section>
                <Section label="hash with noted text">
                    <ArgsTable node={notedHash} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            const clearedBox = within(caseBox(canvasElement, 'cleared'))
            await expect(clearedBox.getByText('maybeHash')).toBeVisible()
            await expect(clearedBox.getByText('—')).toBeVisible()
            expect(clearedBox.queryByRole('button', {name: 'copy'})).toBeNull()

            const hashBox = caseBox(canvasElement, 'hash without note')
            await expect(within(hashBox).getByText(OLD_TEXT)).toBeVisible()
            await expect(within(hashBox).getByRole('button', {name: 'copy'})).toBeVisible()
            expect(hashBox.querySelector('[data-slot=collapsible-trigger]')).toBeNull()

            const notedBox = caseBox(canvasElement, 'hash with noted text')
            await expect(within(notedBox).getByText(OLD_TEXT)).toBeVisible()
            await expect(within(notedBox).getByRole('button', {name: 'copy'})).toBeVisible()
            await expect(within(notedBox).getByRole('link', {name: 'Referendum #9'})).toHaveAttribute('href', '/referendum/9?tab=text')
            await expect(within(notedBox).getByText('DEX pool title', {exact: false})).toBeVisible()
            await expect(within(notedBox).getByRole('link', {name: '100-1'})).toHaveAttribute('href', '/extrinsic/100-1')
            await expect(within(notedBox).getByText('Creation of the first DEX liquidity pool', {exact: false})).toBeVisible()
            expect(notedBox.querySelector('[data-slot=collapsible-trigger]')).toBeNull()

            fitsTables(canvasElement)
        },
    }
})()

export const SingleFieldEvent: Story = (() => {
    const node = describeEvent({pallet: 'Balances', method: 'Unexpected', args: {__kind: 'BalanceUpdated'}, specVersion: SPEC})!
    return {
        render: () => <ArgsTable node={node} chain={CHAIN_PROPS} />,
        play: async ({canvas, canvasElement}) => {
            await expect(canvas.getByText('BalanceUpdated')).toBeVisible()
            expect(canvasElement.querySelector('[data-slot=args-table] > .flex')).not.toBeNull()
            fitsTables(canvasElement)
        },
    }
})()

export const SpendLinks: Story = (() => {
    const fromRef = view('Treasury', 'payout', {index: 0})
    nodesOf([fromRef], 'spend')[0].referendum = {index: 0, title: DEX}

    const localUntitled = describeEvent({pallet: 'Treasury', method: 'Awarded', args: {proposalIndex: 2, award: '1000000000000000000', account: BOB}, specVersion: SPEC})!
    nodesOf([localUntitled], 'spend')[0].referendum = {index: 7, title: null}

    const unknown = view('Treasury', 'payout', {index: 4})

    return {
        render: () => (
            <div className="space-y-4">
                <Section label="titled referendum">
                    <ArgsTable node={fromRef} chain={CHAIN_PROPS} />
                </Section>
                <Section label="local untitled referendum">
                    <ArgsTable node={localUntitled} chain={CHAIN_PROPS} />
                </Section>
                <Section label="unknown referendum">
                    <ArgsTable node={unknown} chain={CHAIN_PROPS} />
                </Section>
            </div>
        ),
        play: async ({canvasElement}) => {
            const titledBox = within(caseBox(canvasElement, 'titled referendum'))
            await expect(titledBox.getByText('#0')).toBeVisible()
            await expect(titledBox.getByRole('link', {name: DEX})).toHaveAttribute('href', '/referendum/0')

            const untitledBox = within(caseBox(canvasElement, 'local untitled referendum'))
            await expect(untitledBox.getByText('#2')).toBeVisible()
            await expect(untitledBox.getByRole('link', {name: 'Referendum #7'})).toHaveAttribute('href', '/referendum/7')

            const unknownBox = within(caseBox(canvasElement, 'unknown referendum'))
            await expect(unknownBox.getByText('#4')).toBeVisible()
            expect(unknownBox.queryByRole('link')).toBeNull()

            fitsTables(canvasElement)
        },
    }
})()

export const SubIdentitiesList: Story = {
    render: () => (
        <div className="space-y-4">
            <Section label="empty">
                <ArgsTable node={view('Identity', 'set_subs', {subs: []})} chain={CHAIN_PROPS} />
            </Section>
            <Section label="uniform depth">
                <ArgsTable
                    node={view('Identity', 'set_subs', {
                        subs: [
                            ['0x0c75ace1a6f6b7857e03f08e170590ed34fbded0b415d37de2dda6c2fa2bf85d', {value: '0x56616c696461746f7231', __kind: 'Raw10'}],
                            ['0x0c75ace1f15ade9f7c63fbe5cf37982d9699a2667e14c789f37b5b720cba8e10', {value: '0x56616c696461746f7232', __kind: 'Raw10'}],
                        ],
                    })}
                    chain={CHAIN_PROPS}
                />
            </Section>
            <Section label="mixed depth">
                <ArgsTable
                    node={view('Identity', 'set_subs', {
                        subs: [
                            ['0x0c75ace1a6f6b7857e03f08e170590ed34fbded0b415d37de2dda6c2fa2bf85d', {value: '0x56616c696461746f7231', __kind: 'Raw10'}],
                            ['0x0c75ace1f15ade9f7c63fbe5cf37982d9699a2667e14c789f37b5b720cba8e10', {__kind: 'None'}],
                        ],
                    })}
                    chain={CHAIN_PROPS}
                />
            </Section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const emptyBox = caseBox(canvasElement, 'empty')
        await expect(within(emptyBox).getByText('subs')).toBeVisible()
        await expect(within(emptyBox).getByText('—')).toBeVisible()
        expect(emptyBox.querySelector('table')).toBeNull()

        const uniformBox = within(caseBox(canvasElement, 'uniform depth'))
        for (const text of ['AccountId32', 'Data', 'Validator1', 'Validator2', 'Raw10']) {
            await expect(uniformBox.getAllByText(text, {exact: false})[0]).toBeVisible()
        }

        const mixedBox = within(caseBox(canvasElement, 'mixed depth'))
        for (const text of ['Raw10', 'Validator1', 'None']) await expect(mixedBox.getAllByText(text, {exact: false})[0]).toBeVisible()
        expect(mixedBox.getByText('None').closest('td')!.colSpan).toBe(2)

        fitsTables(canvasElement)
    },
}

export const TimestampSet = story('Timestamp', 'set', {now: '1789347605691'}, ['2026-09-14 01:00:05'])

// a track id reads by the name the runtime gives it across calls and tuple events
export const TrackNames: Story = {
    render: () => (
        <div className="space-y-4">
            <Section label="delegate call">
                <ArgsTable node={view('ConvictionVoting', 'delegate', {class: 30, to: ID(ALICE), conviction: {__kind: 'Locked1x'}, balance: '1000000000000000000'})} chain={CHAIN_PROPS} />
            </Section>
            <Section label="delegated event">
                <ArgsTable node={describeEvent({pallet: 'ConvictionVoting', method: 'Delegated', args: [ALICE, BOB, 30], specVersion: SPEC})!} chain={CHAIN_PROPS} />
            </Section>
            <Section label="unlock call">
                <ArgsTable node={view('ConvictionVoting', 'unlock', {class: 32, target: ID(BOB)})} chain={CHAIN_PROPS} />
            </Section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const del = within(caseBox(canvasElement, 'delegate call'))
        await expect(del.getByText('Small Spender')).toBeVisible()
        await expect(del.getByText('Locked1x')).toBeVisible()

        await expect(within(caseBox(canvasElement, 'delegated event')).getByText('Small Spender')).toBeVisible()
        await expect(within(caseBox(canvasElement, 'unlock call')).getByText('Big Spender')).toBeVisible()

        fitsTables(canvasElement)
    },
}

export const Transfer = story('Balances', 'transfer_keep_alive', {dest: ID(ALICE), value: '17700000000000000000000'}, ['Id', '17,700'])

// withCallViews strips large payloads while keeping previews and download links, and findBytes resolves them by hash
export const WithCallViewsAndFindBytes: Story = (() => {
    const noted = encodedCall({__kind: 'System', value: {__kind: 'set_code', code: BIG_CODE}})
    const codeHash = blake2_256(new Uint8Array(20_000).fill(0xcd))
    const row = callView('Preimage', 'note_preimage', {bytes: noted})

    return {
        render: () => <ArgsView node={row.view} raw={row.args} chain={CHAIN_PROPS} />,
        play: async ({canvas, canvasElement, userEvent}) => {
            await expect(canvas.getByText('System.set_code')).toBeVisible()
            await expect(canvas.getByText('0xcdcdcdcd…cdcdcdcd (20,000 bytes)')).toBeVisible()
            expect(canvas.getAllByRole('link', {name: 'download'}).some(link => link.getAttribute('href') === `/api/bytes?call=call&hash=${codeHash}`)).toBe(true)
            await openTab(canvasElement, 'JSON', userEvent)
            expect(canvasElement.textContent).not.toContain('cd'.repeat(100))
            await openTab(canvasElement, 'Table', userEvent)
            fitsTables(canvasElement)

            const sentCode = JSON.stringify([row])
            expect(sentCode).not.toContain('cd'.repeat(100))
            expect(sentCode).toContain('"method":"set_code"')
            expect(sentCode).toContain('(20,000 bytes)')
            expect(sentCode).toContain(`/api/bytes?call=call&hash=${codeHash}`)

            const remarkCall = (hex: string) => ({__kind: 'System', value: {__kind: 'remark', remark: hex}})
            const sentRemarks = JSON.stringify(
                withCallViews([
                    callRow('System', 'remark', {remark: BINARY_REMARK}),
                    callRow('System', 'remark', {remark: textHex(LONG_REMARK_TEXT)}),
                    callRow('Utility', 'batch', {calls: [remarkCall(BINARY_REMARK), remarkCall(textHex(LONG_REMARK_TEXT))]}, [{}]),
                ])
            )
            expect(sentRemarks).not.toContain(BINARY_REMARK)
            expect(sentRemarks).not.toContain(textHex(LONG_REMARK_TEXT))
            expect(sentRemarks).not.toContain('and the rest')
            expect(sentRemarks).toContain('/api/bytes?call=call&hash=')

            const longPreimageHex = textHex(SPLIT_LONG_TEXT)
            const [notedLongText] = withCallViews([callRow('Preimage', 'note_preimage', {bytes: longPreimageHex})])
            const textNode = nodesOf([notedLongText.view], 'text')[0]
            expect(textNode.full).toBe(`/api/bytes?call=call&hash=${hexHash(longPreimageHex)}`)
            expect(textNode.text).toBe(SPLIT_LONG_PREVIEW)

            const hex16384 = `0x${'ab'.repeat(16_384)}`
            const hex16385 = `0x${'ab'.repeat(16_385)}`
            const atLimitView = describeProposalArgs({pallet: 'EVM', method: 'call', args: {...EVM_CALL_BASE, input: hex16384}, specVersion: SPEC, nested: false})
            const overLimitView = describeProposalArgs({pallet: 'EVM', method: 'call', args: {...EVM_CALL_BASE, input: hex16385}, specVersion: SPEC, nested: false})
            const inputHex = (node: typeof atLimitView) => {
                if (node?.kind !== 'fields') throw new Error('expected fields')
                const field = node.fields.find(([k]) => k === 'input')?.[1]
                if (field?.kind !== 'hex') throw new Error('expected hex input')
                return field.hex
            }
            expect(inputHex(atLimitView)).toBe(hex16384)
            expect(inputHex(overLimitView)).toBe('0xabababab…abababab (16,385 bytes)')

            const inline = encodedCall(BINARY_CALL)
            expect(findBytes({bytes: noted}, codeHash, SPEC)).toBe(BIG_CODE)
            expect(findBytes([{args: {remark: BINARY_REMARK}}], REMARK_HASH, SPEC)).toBe(BINARY_REMARK)
            expect(findBytes({proposal: {__kind: 'Inline', value: inline}}, REMARK_HASH, SPEC)).toBe(BINARY_REMARK)
            expect(findBytes({remark: '0xabcd'}, REMARK_HASH, SPEC)).toBeUndefined()
        },
    }
})()
