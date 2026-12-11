import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {encodeAbiParameters, keccak256, parseAbi, toEventSelector, toHex} from 'viem'
import {HEAD, rows, squidId} from '../../../../../mock/fixtures.js'
import {calldata, evmLog, evmTx, exit, EXIT, SELECTOR, TOPIC, topicOf, units, word} from '../../../../../mock/fixtures/evm.js'
import {NST} from '../../../../../mock/fixtures/sourcify.js'
import {all, cardsFit, expectPagersFit, filterOptions, tabCount, tabPanel} from '../../../../.storybook/fit'
import {fourbyte} from '../../../../.storybook/fourbyte'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import {sourcify} from '../../../../.storybook/sourcify'
import {urlUpdates} from '../../../../.storybook/url'
import {shortHash} from '@/lib/format'
import EvmAddressPage from './page'
import {addressPage, alice, bob, contract, deploy} from './page.stories.helpers'

export default {title: 'Pages/EVM Address/Events', ...pageMeta(EvmAddressPage)}

const EVENTS_TAB = {tab: 'events'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)
const activePage = (root: Element) => within(root.querySelector<HTMLElement>('[data-slot=pagination]')!).getByRole('link', {current: 'page'}).textContent
const lastUpdate = () => urlUpdates.mock.lastCall![0]

const mintAbi = parseAbi([
    'event Mint(address indexed to, uint256 amount)',
    'event Pause(address indexed account)',
    'function mint(address to, uint256 amount)',
])
const mintTopic0 = toEventSelector(mintAbi[0])
const pauseTopic0 = toEventSelector(mintAbi[1])

const profileAbi = parseAbi(['event ProfileUpdated(string indexed handle, address indexed owner, (uint256 tier, bool active) meta)'])
const profileTopic0 = toEventSelector(profileAbi[0])

const dispatchAbi = parseAbi(['event Dispatch(address indexed sender, uint32 indexed destination, bytes32 indexed recipient, bytes message)'])
const dispatchTopic0 = toEventSelector(dispatchAbi[0])

const feeAbi = parseAbi(['event ProtocolFeePaid(address indexed sender, uint256 amount)'])
const feeTopic0 = toEventSelector(feeAbi[0])

const overloadedAbi = parseAbi([
    'event Claimed(address indexed who, uint256 amount)',
    'event Claimed(address indexed who, uint256 amount, uint256 epoch)',
])
const claimedV1Topic0 = toEventSelector(overloadedAbi[0])
const claimedV2Topic0 = toEventSelector(overloadedAbi[1])

const rawTopic0 = '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890'
const longBytesPayload = `0x${'ab'.repeat(120)}` as `0x${string}`
const rawTwoWords = `0x${word(12345)}${toHex('Numen', {size: 32}).slice(2)}`

const mintTx = evmTx(HEAD - 2, 0, {
    from: alice,
    to: contract,
    input: calldata('0x40c10f19', bob, units(500, 18)),
    ...exit(EXIT.returned),
})
const mintLog = evmLog(mintTx, 0, {
    address: contract,
    topics: [mintTopic0, topicOf(bob)],
    data: `0x${word(units(500, 18))}`,
})

const multiEventLogs = rows(63, (height: number, i: number) => {
    const kind = i % 3
    const tx = evmTx(height, i % 4, {
        from: i % 2 === 0 ? alice : bob,
        to: contract,
        input: kind === 0 ? calldata(SELECTOR.transfer, bob, units(10 + i, 18)) : calldata(SELECTOR.approve, alice, units(100, 18)),
        ...exit(EXIT.returned),
    })
    if (kind === 0) {
        return evmLog(tx, i % 5, {
            address: contract,
            topics: [TOPIC.transfer, topicOf(alice), topicOf(bob)],
            data: `0x${word(units(10 + i, 18))}`,
        })
    }
    if (kind === 1) {
        return evmLog(tx, i % 5, {
            address: contract,
            topics: [TOPIC.sync],
            data: `0x${word(units(1_000 + i, 18))}${word(units(2_000 + i, 18))}`,
        })
    }
    return evmLog(tx, i % 5, {
        address: contract,
        topics: [TOPIC.deposit, topicOf(alice)],
        data: `0x${word(units(5 + i, 18))}`,
    })
})

export const Empty: StoryObj = {
    ...addressPage(contract, {created: [deploy]}, EVENTS_TAB),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No events emitted by this contract.')).toBeVisible()
        expect(tabCount(canvasElement, 'events')).toBe('0')
        expect(canvas.queryByRole('combobox', {name: 'Event'})).toBeNull()
        expect(canvas.queryByRole('textbox', {name: 'Search by Block No.'})).toBeNull()
    },
}

export const VerifiedEmpty: StoryObj = {
    ...addressPage(contract, {created: [deploy]}, EVENTS_TAB, [sourcify({body: {...NST, abi: [...mintAbi]}})]),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No events emitted by this contract.')).toBeVisible()
        expect(tabCount(canvasElement, 'events')).toBe('0')
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['[All 0]', 'Mint 0', 'Pause 0'])
        await expect(canvas.getByRole('textbox', {name: 'Search by Block No.'})).toBeVisible()
    },
}

export const One: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: [mintLog]}, EVENTS_TAB, [sourcify({body: {...NST, abi: [...mintAbi]}})]),
    play: all(cardsFit, async ({canvasElement, userEvent}) => {
        const panel = tabPanel(canvasElement, 'Address')
        const scope = within(panel)
        const table = scope.getByRole('columnheader', {name: 'Method'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual([
            'Txn Hash|Block|Age | Date (UTC)',
            'Method',
            'Event Logs',
        ])
        expect(scope.getByLabelText('Event logs are used by developers or external UI providers for keeping track of contract actions and for auditing')).toBeVisible()
        await expect(panel).toHaveTextContent('Mint')
        await expect(panel).toHaveTextContent('index_topic_1')

        const topic1 = scope.getByRole('group', {name: 'Topic 1 format'})
        await userEvent.click(within(topic1).getByRole('button', {name: 'Hex'}))
        await expect(panel).toHaveTextContent(mintLog.topics[1])
        await userEvent.click(within(topic1).getByRole('button', {name: 'Dec'}))
        await expect(panel).not.toHaveTextContent(mintLog.topics[1])

        const dataGroup = scope.getByRole('group', {name: 'Log data format'})
        await expect(panel).toHaveTextContent('amount')
        await userEvent.click(within(dataGroup).getByRole('button', {name: 'Hex'}))
        await expect(panel).toHaveTextContent(mintLog.data)
        await userEvent.click(within(dataGroup).getByRole('button', {name: 'Dec'}))
        await expect(panel).toHaveTextContent('500000000000000000000')
    }),
}

const stateTx = (offset: number, input = calldata('0x12345678')) => evmTx(HEAD - 10 - offset, 0, {from: alice, to: contract, input, ...exit(EXIT.returned)})

const everyDecodingLogs = [
    evmLog(stateTx(0), 0, {
        address: contract,
        topics: [profileTopic0, keccak256(toHex('numen-core')), topicOf(alice)],
        data: encodeAbiParameters([{type: 'tuple', components: [{name: 'tier', type: 'uint256'}, {name: 'active', type: 'bool'}]}], [{tier: 3n, active: true}]),
    }),
    evmLog(stateTx(1, calldata(SELECTOR.swapExactETHForTokens, units(10, 18), 0x80, bob, 1_790_000_000)), 1, {
        address: contract,
        topics: [TOPIC.swap, topicOf(alice), topicOf(bob)],
        data: `0x${word(units(1, 18))}${word(0)}${word(0)}${word(units(250, 18))}`,
    }),
    evmLog(stateTx(2), 2, {
        address: contract,
        topics: [dispatchTopic0, topicOf(alice), `0x${word(8453)}`, topicOf(bob)],
        data: encodeAbiParameters([{type: 'bytes'}], [longBytesPayload]),
    }),
    evmLog(stateTx(3), 3, {
        address: contract,
        topics: [feeTopic0, topicOf(alice)],
        data: `0x${word(units(5, 18))}`,
    }),
    evmLog(stateTx(4), 4, {
        address: contract,
        topics: [rawTopic0],
        data: rawTwoWords,
    }),
    evmLog(stateTx(5), 5, {
        address: contract,
        topics: [],
        data: `0x${word(99)}`,
    }),
    evmLog(stateTx(6), 6, {
        address: contract,
        topics: [TOPIC.sync],
        data: `0x${word(1000)}${word(2000)}`,
        transaction: null,
        extrinsic: {id: squidId(HEAD - 16, 1), pallet: 'Revive', method: 'call'},
    }),
    evmLog(stateTx(7), 7, {
        address: contract,
        topics: [],
        data: `0x${word(0)}`,
    }),
    evmLog(stateTx(8), 8, {
        address: contract,
        topics: [],
        data: '0x',
        transaction: null,
        extrinsic: null,
    }),
]

export const EveryDecodingState: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: everyDecodingLogs}, EVENTS_TAB, [
        sourcify({body: {...NST, abi: [...profileAbi]}}),
        fourbyte({
            events: {
                [dispatchTopic0]: [{name: 'Dispatch(address,uint32,bytes32,bytes)', hasVerifiedContract: true}],
                [feeTopic0]: [{name: 'ProtocolFeePaid(address,uint256)', hasVerifiedContract: true}],
            },
        }),
    ]),
    play: all(cardsFit, async ({canvasElement, userEvent}) => {
        const panel = tabPanel(canvasElement, 'Address')
        const bodyRows = [...panel.querySelectorAll('tbody tr')] as HTMLElement[]
        expect(bodyRows).toHaveLength(9)

        // Row 0: Sourcify verified + hashed indexed string
        await expect(bodyRows[0]).toHaveTextContent('ProfileUpdated')
        await expect(within(bodyRows[0]).getByText('keccak256')).toBeVisible()
        await expect(bodyRows[0]).toHaveTextContent('tier')

        // Row 1: Built-in Swap
        await expect(bodyRows[1]).toHaveTextContent('Swap')
        await expect(bodyRows[1]).toHaveTextContent('amount1Out')

        // Row 2: 4byte resolved + long bytes More/Less toggle
        await expect(bodyRows[2]).toHaveTextContent('Dispatch')
        await expect(within(bodyRows[2]).getByText('4byte')).toBeVisible()
        await expect(bodyRows[2]).not.toHaveTextContent(longBytesPayload)
        await userEvent.click(within(bodyRows[2]).getByRole('button', {name: 'More'}))
        await expect(bodyRows[2]).toHaveTextContent(longBytesPayload)
        await userEvent.click(within(bodyRows[2]).getByRole('button', {name: 'Less'}))
        await expect(bodyRows[2]).not.toHaveTextContent(longBytesPayload)

        // Row 3: 4byte ambiguous signature only + raw data dropdown
        await expect(bodyRows[3]).toHaveTextContent('ProtocolFeePaid')
        await expect(within(bodyRows[3]).queryByRole('group', {name: 'Topic 1 format'})).toBeNull()
        await expect(within(bodyRows[3]).getByRole('combobox', {name: 'Log data format'})).toBeVisible()

        // Row 4: Undecoded raw log toggling Hex -> Number -> Text -> Hex
        const rawSelect = within(bodyRows[4]).getByRole('combobox', {name: 'Log data format'})
        await expect(bodyRows[4]).toHaveTextContent(rawTwoWords)
        await userEvent.click(rawSelect)
        await userEvent.click(await within(document.body).findByRole('option', {name: 'Number'}))
        await expect(bodyRows[4]).toHaveTextContent('[0]: 12345')
        await expect(bodyRows[4]).toHaveTextContent('[1]:')
        await userEvent.click(rawSelect)
        await userEvent.click(await within(document.body).findByRole('option', {name: 'Text'}))
        await expect(bodyRows[4]).toHaveTextContent('09Numen')
        await userEvent.click(rawSelect)
        await userEvent.click(await within(document.body).findByRole('option', {name: 'Hex'}))
        await expect(bodyRows[4]).toHaveTextContent(rawTwoWords)

        // Row 5: Anonymous log with single-word raw data renders bare number without [0]:
        await expect(within(bodyRows[5]).queryByText('0')).toBeNull()
        await expect(bodyRows[5]).toHaveTextContent(word(99))
        const singleWordSelect = within(bodyRows[5]).getByRole('combobox', {name: 'Log data format'})
        await userEvent.click(singleWordSelect)
        await userEvent.click(await within(document.body).findByRole('option', {name: 'Number'}))
        const singleWordCell = bodyRows[5].children[2] as HTMLElement
        expect(within(singleWordCell).getByText('99')).toBeVisible()
        expect(singleWordCell).not.toHaveTextContent('[0]:')
        await userEvent.click(singleWordSelect)
        await userEvent.click(await within(document.body).findByRole('option', {name: 'Hex'}))

        // Row 6: Revive.call fallback when transaction is null
        await expect(within(bodyRows[6]).getByRole('link', {name: `${HEAD - 16}-1`})).toHaveAttribute('href', `/extrinsic/${HEAD - 16}-1`)
        await expect(within(bodyRows[6]).getByText('Revive.call')).toBeVisible()

        // Row 7: All-zero raw bytes decode to empty UTF-8 text and show em-dash
        const zeroSelect = within(bodyRows[7]).getByRole('combobox', {name: 'Log data format'})
        await userEvent.click(zeroSelect)
        await userEvent.click(await within(document.body).findByRole('option', {name: 'Text'}))
        expect(within(bodyRows[7].children[2] as HTMLElement).getByText('—')).toBeVisible()
        await userEvent.click(zeroSelect)
        await userEvent.click(await within(document.body).findByRole('option', {name: 'Hex'}))

        // Row 8: Null tx + null extrinsic + empty anonymous log render em-dash across all three columns
        expect(bodyRows[8].querySelector('a[href^="/tx/"]')).toBeNull()
        expect(bodyRows[8].querySelector('a[href^="/extrinsic/"]')).toBeNull()
        expect(bodyRows[8].children[0].querySelector('div > div')!.textContent).toBe('—')
        expect(bodyRows[8].children[1].textContent).toBe('—')
        expect(bodyRows[8].children[2].textContent).toBe('—')

        // Dropdown includes Anonymous alongside decoded and raw topics
        const options = await filterOptions(canvasElement, 'Event')
        expect(options).toContain('Anonymous 3')
        expect(options).toContain(`${shortHash(rawTopic0)} 1`)
    }),
}

const overloadedLogs = [
    evmLog(stateTx(0), 0, {address: contract, topics: [claimedV1Topic0, topicOf(alice)], data: `0x${word(100)}`}),
    evmLog(stateTx(1), 0, {address: contract, topics: [claimedV1Topic0, topicOf(bob)], data: `0x${word(200)}`}),
    evmLog(stateTx(2), 0, {address: contract, topics: [claimedV2Topic0, topicOf(alice)], data: `0x${word(300)}${word(2)}`}),
]

export const OverloadedEvents: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: overloadedLogs}, EVENTS_TAB, [sourcify({body: {...NST, abi: [...overloadedAbi]}})]),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Event')).toEqual([
            '[All 3]',
            `Claimed (${shortHash(claimedV1Topic0)}) 2`,
            `Claimed (${shortHash(claimedV2Topic0)}) 1`,
        ])
    },
}

export const FilterByEvent: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: multiEventLogs}, {...EVENTS_TAB, event: TOPIC.transfer}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'events')).toBe('63')
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['All 63', 'Deposit 21', 'Sync 21', '[Transfer 21]'])
        const bodyRows = [...tabPanel(canvasElement, 'Address').querySelectorAll('tbody tr')]
        expect(bodyRows).toHaveLength(20)
        for (const row of bodyRows) expect(row).toHaveTextContent('Transfer')
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'events', event: TOPIC.transfer})
    },
}

const unseenTopic0 = '0x1111111111111111111111111111111111111111111111111111111111111111'
const targetHeight = (multiEventLogs[0] as {block: {height: number}}).block.height
const blockLogs = [
    evmLog(evmTx(targetHeight, 0, {from: alice, to: contract, input: calldata(SELECTOR.transfer, bob, units(1, 18))}), 0, {
        address: contract,
        topics: [TOPIC.transfer, topicOf(alice), topicOf(bob)],
        data: `0x${word(units(1, 18))}`,
    }),
    evmLog(evmTx(targetHeight, 1, {from: bob, to: contract, input: calldata(SELECTOR.transfer, alice, units(2, 18))}), 1, {
        address: contract,
        topics: [TOPIC.sync],
        data: `0x${word(100)}${word(200)}`,
    }),
    evmLog(evmTx(targetHeight - 5, 0, {from: alice, to: contract, input: calldata(SELECTOR.approve, bob, units(3, 18))}), 0, {
        address: contract,
        topics: [TOPIC.deposit, topicOf(alice)],
        data: `0x${word(units(3, 18))}`,
    }),
]
const anonymousMixLogs = [
    ...blockLogs,
    evmLog(stateTx(20), 0, {address: contract, topics: [], data: `0x${word(7)}`}),
    evmLog(stateTx(21), 1, {address: contract, topics: [], data: `0x${word(8)}`}),
]

// filtering by ?event=anonymous keeps only topic-less logs and marks Anonymous selected
export const FilterByAnonymous: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: anonymousMixLogs}, {...EVENTS_TAB, event: 'anonymous'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'events')).toBe('5')
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['All 5', '[Anonymous 2]', 'Deposit 1', 'Sync 1', 'Transfer 1'])
        const bodyRows = [...tabPanel(canvasElement, 'Address').querySelectorAll('tbody tr')] as HTMLElement[]
        expect(bodyRows).toHaveLength(2)
        for (const row of bodyRows) expect(within(row).queryByText('0')).toBeNull()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'events', event: 'anonymous'})
        expectPagersFit(canvasElement)
    },
}

// deep-linking an unseen H256 topic0 adds a 0-count shortHash option and shows the filtered empty state
export const FilterByUnseenTopic: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: blockLogs}, {...EVENTS_TAB, event: unseenTopic0}),
    play: async ({canvas, canvasElement}) => {
        expect(tabCount(canvasElement, 'events')).toBe('3')
        await expect(canvas.getByText('No matching events.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'Clear all filters'})).toHaveAttribute('href', `/address/${contract}?tab=events`)
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['All 3', 'Deposit 1', 'Sync 1', 'Transfer 1', `[${shortHash(unseenTopic0)} 0]`])
    },
}

// malformed ?event= values are ignored and fall back to showing all events
export const MalformedEventIgnored: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: blockLogs}, {...EVENTS_TAB, event: 'not-a-topic'}),
    play: async ({canvasElement}) => {
        expect(tabPanel(canvasElement, 'Address').querySelectorAll('tbody tr')).toHaveLength(3)
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['[All 3]', 'Deposit 1', 'Sync 1', 'Transfer 1'])
    },
}

export const FilterByBlock: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: blockLogs}, {...EVENTS_TAB, block: String(targetHeight)}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(tabCount(canvasElement, 'events')).toBe('3')
        const bodyRows = [...tabPanel(canvasElement, 'Address').querySelectorAll('tbody tr')]
        expect(bodyRows).toHaveLength(2)
        // cross-faceted counts only count logs in targetHeight, keeping zero-count events visible
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['[All 2]', 'Sync 1', 'Transfer 1', 'Deposit 0'])
        const input = canvas.getByRole('textbox', {name: 'Search by Block No.'})
        await expect(input).toHaveValue(String(targetHeight))

        // clearing updates URL immediately without waiting for debounce
        await userEvent.click(canvas.getByRole('button', {name: 'Clear block filter'}))
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(1))
        expect(lastUpdate().queryString).toBe('?tab=events')
        expect(lastUpdate().options).toMatchObject({history: 'push', shallow: false, scroll: false})

        // typing a block height debounces and writes block to URL
        await userEvent.type(input, String(targetHeight - 5))
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(2))
        expect(lastUpdate().queryString).toBe(`?tab=events&block=${targetHeight - 5}`)
    },
}

export const FilterByFormattedBlock: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: blockLogs}, {...EVENTS_TAB, block: `#${targetHeight.toLocaleString('en-US')}`}),
    play: async ({canvasElement}) => {
        const bodyRows = [...tabPanel(canvasElement, 'Address').querySelectorAll('tbody tr')]
        expect(bodyRows).toHaveLength(2)
    },
}

export const FilterCombined: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: blockLogs}, {...EVENTS_TAB, event: TOPIC.transfer, block: String(targetHeight)}),
    play: all(cardsFit, async ({canvasElement}) => {
        const bodyRows = [...tabPanel(canvasElement, 'Address').querySelectorAll('tbody tr')]
        expect(bodyRows).toHaveLength(1)
        await expect(bodyRows[0]).toHaveTextContent('Transfer')
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['All 2', 'Sync 1', '[Transfer 1]', 'Deposit 0'])
    }),
}

// combining a block filter with an event absent from that block narrows its count to zero while keeping it selected
export const FilterCombinedEmpty: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: blockLogs}, {...EVENTS_TAB, event: TOPIC.deposit, block: String(targetHeight)}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(within(canvasElement).getByRole('combobox', {name: 'Event'})).toHaveTextContent('Deposit')
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['All 2', 'Sync 1', 'Transfer 1', '[Deposit 0]'])
        await expect(canvas.getByText('No matching events.')).toBeVisible()
    }),
}

// block=0 is a valid block height boundary rather than a falsy omission
const genesisLog = evmLog(evmTx(0, 0, {from: alice, to: contract, input: calldata(SELECTOR.transfer, bob, units(1, 18))}), 0, {
    address: contract,
    topics: [TOPIC.transfer, topicOf(alice), topicOf(bob)],
    data: `0x${word(units(1, 18))}`,
})

export const FilterGenesisBlock: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: [...blockLogs, genesisLog]}, {...EVENTS_TAB, block: '0'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('textbox', {name: 'Search by Block No.'})).toHaveValue('0')
        const bodyRows = [...tabPanel(canvasElement, 'Address').querySelectorAll('tbody tr')]
        expect(bodyRows).toHaveLength(1)
        await expect(bodyRows[0]).toHaveTextContent('#0')
    }),
}

export const InvalidBlock: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: blockLogs}, {...EVENTS_TAB, block: 'abc'}),
    play: async ({canvas, userEvent}) => {
        const input = canvas.getByRole('textbox', {name: 'Search by Block No.'})
        await expect(input).toHaveAttribute('aria-invalid', 'true')
        await expect(canvas.getByText('Enter a valid block number')).toBeVisible()
        await expect(canvas.getByText('No matching events.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'Clear all filters'})).toHaveAttribute('href', `/address/${contract}?tab=events`)

        // 32-bit signed Postgres Int upper bound: 2147483647 valid, 2147483648 invalid
        await userEvent.clear(input)
        await userEvent.type(input, '2147483647')
        await expect(input).not.toHaveAttribute('aria-invalid', 'true')
        await userEvent.clear(input)
        await userEvent.type(input, '2147483648')
        await expect(input).toHaveAttribute('aria-invalid', 'true')
    },
}

export const FilteredEmpty: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: blockLogs}, {...EVENTS_TAB, block: '12345'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching events.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'Clear all filters'})).toHaveAttribute('href', `/address/${contract}?tab=events`)
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['[All 0]', 'Deposit 0', 'Sync 0', 'Transfer 0'])
    },
}

// an unverified 0-log contract with a block filter keeps the Block input while omitting the Event combobox
export const EmptyContractBlockFilter: StoryObj = {
    ...addressPage(contract, {created: [deploy]}, {...EVENTS_TAB, block: '12345'}),
    play: async ({canvas, canvasElement}) => {
        expect(tabCount(canvasElement, 'events')).toBe('0')
        expect(canvas.queryByRole('combobox', {name: 'Event'})).toBeNull()
        await expect(canvas.getByRole('textbox', {name: 'Search by Block No.'})).toHaveValue('12345')
        await expect(canvas.getByText('No matching events.')).toBeVisible()
    },
}

export const Many: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: multiEventLogs}, EVENTS_TAB),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'events')).toBe('63')
        expectPagersFit(canvasElement)
    },
}

export const Page2: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: multiEventLogs}, {...EVENTS_TAB, page: '2'}),
    play: async ({canvasElement}) => {
        expect(tabPanel(canvasElement, 'Address').querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('2')
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'events'})
        expectPagersFit(canvasElement)
    },
}

export const LastPage: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: multiEventLogs}, {...EVENTS_TAB, page: lastPage(multiEventLogs.length)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tabPanel(canvasElement, 'Address').querySelectorAll('tbody tr')).toHaveLength(3)
        expect(activePage(canvasElement)).toBe('4')
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'events'})
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: multiEventLogs}, {...EVENTS_TAB, page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No events emitted by this contract.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// past CONTRACT_EVENT_SCAN_LIMIT (500), topic discovery switches to (address, topic0) skip-scan
const skipScanLogs = rows(505, (height: number, i: number) => {
    const tx = evmTx(height, 0, {from: alice, to: contract, input: calldata(SELECTOR.transfer, bob, units(1, 18))})
    if (i === 0) return evmLog(tx, 0, {address: contract, topics: [], data: `0x${word(1)}`})
    const topic0 = i % 2 === 0 ? TOPIC.transfer : TOPIC.sync
    return evmLog(tx, 0, {
        address: contract,
        topics: topic0 === TOPIC.transfer ? [topic0, topicOf(alice), topicOf(bob)] : [topic0],
        data: topic0 === TOPIC.transfer ? `0x${word(1)}` : `0x${word(1)}${word(2)}`,
    })
})

export const SkipScanOver500: StoryObj = {
    ...addressPage(contract, {created: [deploy], logs: skipScanLogs}, EVENTS_TAB),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'events')).toBe('505')
        expect(await filterOptions(canvasElement, 'Event')).toEqual(['[All 505]', 'Sync 252', 'Transfer 252', 'Anonymous 1'])
    },
}
