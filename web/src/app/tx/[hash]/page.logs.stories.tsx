import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {encodeAbiParameters, keccak256, parseAbi, toEventSelector, toHex} from 'viem'
import {HEAD} from '../../../../../mock/fixtures.js'
import {calldata, evmAddress, evmLog, evmTx, exit, EXIT, nftCollection, NUMN, pair, SELECTOR, TOPIC, topicOf, units, word, WTMR, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {NST} from '../../../../../mock/fixtures/sourcify.js'
import {all, cardsFit, expectAddressForm, expectFits, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {fourbyte} from '../../../../.storybook/fourbyte'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import {sourcify} from '../../../../.storybook/sourcify'
import EvmTxPage from './page'
import {txPage, alice, bob, call, callTransfer, plain, swap, wrap, payout, swapLogs, drops, airdropPage, crowdedPage} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Transaction/Event Logs', ...pageMeta(EvmTxPage)}

const LOGS_TAB = {tab: 'logs'}

export const One: StoryObj = {
    ...txPage(call, {logs: [callTransfer.log], transfers: [callTransfer.transfer]}, LOGS_TAB),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const cards = [...panel.querySelectorAll<HTMLElement>('[data-slot=card] > *')]
        expect(cards).toHaveLength(1)
        await expect(within(cards[0]).getByText('#0')).toBeVisible()
        await expect(cards[0]).toHaveTextContent('Transfer')
        const pager = within(within(panel).getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^1$/)
        expect(pager.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', 'true')
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        expectFits(cards[0])
        expectPagersFit(canvasElement)
    }),
}

export const Empty: StoryObj = {
    ...txPage(plain, {}, LOGS_TAB),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('No events emitted by this transaction.')).toBeVisible()
    }),
}

// every log address keeps its full form and wraps inside its row
export const Swap: StoryObj = {
    ...txPage(swap, {logs: swapLogs, transfers: [wrap.transfer, payout.transfer]}, LOGS_TAB),
    play: all(cardsFit, async ({canvasElement}) => {
        const logs = tabPanel(canvasElement, 'Transaction')
        expectAddressForm(logs)
        expectFits(...[...logs.querySelectorAll('a[href^="/address/"]')].map(link => link.closest('[data-slot=card] > *')!))
    }),
}

export const DecodedToggleDecHex: StoryObj = {
    ...txPage(swap, {logs: [swapLogs[4]], transfers: [wrap.transfer, payout.transfer]}, LOGS_TAB),
    play: async ({canvasElement, userEvent}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(scope.getByText('Event')).toBeVisible()
        await expect(panel).toHaveTextContent('Swap')
        await expect(panel).toHaveTextContent('index_topic_1')
        await expect(panel).toHaveTextContent('index_topic_2')

        const topic1Group = scope.getByRole('group', {name: 'Topic 1 format'})
        await userEvent.click(within(topic1Group).getByRole('button', {name: 'Hex'}))
        await expect(panel).toHaveTextContent(swapLogs[4].topics[1])
        await userEvent.click(within(topic1Group).getByRole('button', {name: 'Dec'}))
        await expect(panel).not.toHaveTextContent(swapLogs[4].topics[1])

        const dataGroup = scope.getByRole('group', {name: 'Log data format'})
        await expect(panel).toHaveTextContent('amount0In')
        await userEvent.click(within(dataGroup).getByRole('button', {name: 'Hex'}))
        await expect(panel).toHaveTextContent(swapLogs[4].data)
        await userEvent.click(within(dataGroup).getByRole('button', {name: 'Dec'}))
        await expect(panel).toHaveTextContent('amount1Out')
        expectFits(panel.querySelector('[data-slot=card]')!)
    },
}

const customAddr = evmAddress(70)
const customEventAbi = parseAbi(['event ProfileUpdated(string indexed handle, address indexed owner, (uint256 tier, bool active) meta)'])
const profileTopic0 = toEventSelector(customEventAbi[0])
const profileTx = evmTx(HEAD - 25, 0, {from: alice, to: customAddr, input: calldata('0x12345678'), ...exit(EXIT.returned)})
const profileLog = evmLog(profileTx, 0, {
    address: customAddr,
    topics: [profileTopic0, keccak256(toHex('numen-core')), topicOf(alice)],
    data: encodeAbiParameters([{type: 'tuple', components: [{name: 'tier', type: 'uint256'}, {name: 'active', type: 'bool'}]}], [{tier: 3n, active: true}]),
})

export const SourcifyVerifiedAndHashedTopic: StoryObj = {
    ...txPage(profileTx, {logs: [profileLog], msw: [sourcify({body: {...NST, abi: [...customEventAbi]}})]}, LOGS_TAB),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(panel).toHaveTextContent('ProfileUpdated')
        await expect(scope.getByText('keccak256')).toBeVisible()
        await expect(scope.queryByRole('group', {name: 'Topic 1 format'})).toBeNull()
        await expect(scope.getByRole('group', {name: 'Topic 2 format'})).toBeVisible()
        await expect(panel).toHaveTextContent('tier')
        await expect(panel).toHaveTextContent('true')
        expectFits(panel.querySelector('[data-slot=card]')!)
    },
}

const bridgeAddr = evmAddress(71)
const dispatchAbi = parseAbi(['event Dispatch(address indexed sender, uint32 indexed destination, bytes32 indexed recipient, bytes message)'])
const dispatchTopic0 = toEventSelector(dispatchAbi[0])
const feeAbi = parseAbi(['event ProtocolFeePaid(address indexed sender, uint256 amount)'])
const feeTopic0 = toEventSelector(feeAbi[0])
const rateAbi = parseAbi(['event RateUpdated(uint256 rate, uint64 epoch)'])
const rateTopic0 = toEventSelector(rateAbi[0])
const fbTx = evmTx(HEAD - 26, 0, {from: alice, to: bridgeAddr, input: calldata('0x81b4e8b4'), ...exit(EXIT.returned)})
const fbLogs = [
    evmLog(fbTx, 0, {address: bridgeAddr, topics: [TOPIC.ownershipTransferred, topicOf(alice), topicOf(bob)], data: '0x'}),
    evmLog(fbTx, 1, {
        address: bridgeAddr,
        topics: [dispatchTopic0, topicOf(alice), `0x${word(8453)}`, topicOf(bob)],
        data: encodeAbiParameters([{type: 'bytes'}], ['0xdeadbeefcafebabe0102030405060708090a0b0c0d0e0f101112131415161718191a']),
    }),
    evmLog(fbTx, 2, {
        address: bridgeAddr,
        topics: [feeTopic0, topicOf(alice)],
        data: `0x${word(units(5, 18))}`,
    }),
    evmLog(fbTx, 3, {
        address: bridgeAddr,
        topics: [rateTopic0],
        data: encodeAbiParameters([{type: 'uint256'}, {type: 'uint64'}], [12500n, 9n]),
    }),
]

export const FourByteResolvedAndAmbiguous: StoryObj = {
    ...txPage(
        fbTx,
        {
            logs: fbLogs,
            msw: [
                fourbyte({
                    events: {
                        [TOPIC.ownershipTransferred]: [{name: 'OwnershipTransferred(address,address)', hasVerifiedContract: true}],
                        [dispatchTopic0]: [{name: 'Dispatch(address,uint32,bytes32,bytes)', hasVerifiedContract: true}],
                        [feeTopic0]: [{name: 'ProtocolFeePaid(address,uint256)', hasVerifiedContract: true}],
                        [rateTopic0]: [{name: 'RateUpdated(uint256,uint64)', hasVerifiedContract: true}],
                    },
                }),
            ],
        },
        LOGS_TAB
    ),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const cards = [...panel.querySelectorAll('[data-slot=card] > *')] as HTMLElement[]
        expect(cards).toHaveLength(4)
        for (const card of cards) await expect(within(card).getByText('4byte')).toBeVisible()
        // OwnershipTransferred (k === n): topics 1 and 2 decoded
        await expect(cards[0]).toHaveTextContent('OwnershipTransferred')
        await expect(within(cards[0]).getByRole('group', {name: 'Topic 1 format'})).toBeVisible()
        await expect(within(cards[0]).getByRole('group', {name: 'Topic 2 format'})).toBeVisible()
        // Dispatch (unique valid indexed split): topics 1-3 and bytes data decoded
        await expect(cards[1]).toHaveTextContent('Dispatch')
        await expect(cards[1]).toHaveTextContent('8453')
        await expect(within(cards[1]).getByText('param0')).toBeVisible()
        await expect(within(cards[1]).getByRole('group', {name: 'Log data format'})).toBeVisible()
        // ProtocolFeePaid (ambiguous indexed placement): signature shown without guessed decoding
        await expect(cards[2]).toHaveTextContent('ProtocolFeePaid')
        await expect(within(cards[2]).queryByRole('group', {name: 'Topic 1 format'})).toBeNull()
        await expect(within(cards[2]).queryByRole('group', {name: 'Log data format'})).toBeNull()
        // RateUpdated (k === 0): all parameters sit in data with positional fallback names
        await expect(cards[3]).toHaveTextContent('RateUpdated')
        await expect(within(cards[3]).queryByRole('group', {name: 'Topic 1 format'})).toBeNull()
        await expect(within(cards[3]).getByRole('group', {name: 'Log data format'})).toBeVisible()
        await expect(within(cards[3]).getByText('param0')).toBeVisible()
        await expect(within(cards[3]).getByText('param1')).toBeVisible()
        await expect(cards[3]).toHaveTextContent('12500')
        await expect(cards[3]).toHaveTextContent('9')
        expectFits(...cards)
    },
}

const rawTopic0 = '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890'
const undecodedLogs = [
    evmLog(fbTx, 0, {address: bridgeAddr, topics: [rawTopic0], data: `0x${word(units(1, 18))}`}),
    evmLog(fbTx, 1, {address: bridgeAddr, topics: [], data: `0x${word(42)}`}),
    evmLog(fbTx, 2, {address: bridgeAddr, topics: [rawTopic0], data: '0x'}),
]

export const UndecodedLog: StoryObj = {
    ...txPage(fbTx, {logs: undecodedLogs}, LOGS_TAB),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const cards = [...panel.querySelectorAll<HTMLElement>('[data-slot=card] > *')]
        expect(cards).toHaveLength(3)
        // unknown topic0 with data
        await expect(within(cards[0]).queryByText('Event')).toBeNull()
        await expect(within(cards[0]).queryByRole('group')).toBeNull()
        await expect(within(cards[0]).getByText('Topics')).toBeVisible()
        await expect(within(cards[0]).getByText('Data')).toBeVisible()
        await expect(cards[0]).toHaveTextContent(rawTopic0)
        // anonymous LOG0 omits both Event and Topics
        await expect(within(cards[1]).queryByText('Event')).toBeNull()
        await expect(within(cards[1]).queryByText('Topics')).toBeNull()
        await expect(within(cards[1]).getByText('Data')).toBeVisible()
        await expect(cards[1]).toHaveTextContent(`0x${word(42)}`)
        // empty 0x data omits Data
        await expect(within(cards[2]).queryByText('Event')).toBeNull()
        await expect(within(cards[2]).getByText('Topics')).toBeVisible()
        await expect(within(cards[2]).queryByText('Data')).toBeNull()
        expectFits(...cards)
    },
}

const AIRDROP_LAST = Number(lastPage(drops.length))

const checkAirdropLogsPage = (page: number, firstIndex: number, lastIndex: number): StoryObj['play'] =>
    all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const cards = [...panel.querySelectorAll<HTMLElement>('[data-slot=card] > *')]
        expect(cards).toHaveLength(20)
        await expect(within(cards[0]).getByText(`#${firstIndex}`)).toBeVisible()
        await expect(within(cards.at(-1)!).getByText(`#${lastIndex}`)).toBeVisible()
        const pager = within(within(panel).getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(new RegExp(`^${page}$`))
        expect(pager.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', String(page === 1))
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', String(page === AIRDROP_LAST))
        expectPagersFit(canvasElement)
    })

export const Airdrop: StoryObj = {
    ...airdropPage('logs'),
    play: checkAirdropLogsPage(1, 0, 19),
}

export const AirdropPage2: StoryObj = {
    ...airdropPage('logs', '2'),
    play: checkAirdropLogsPage(2, 20, 39),
}

export const AirdropLastPage: StoryObj = {
    ...airdropPage('logs', lastPage(drops.length)),
    play: checkAirdropLogsPage(AIRDROP_LAST, 100, 119),
}

export const EmptyPastLastPage: StoryObj = {
    ...airdropPage('logs', '99'),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(scope.getByText('No events emitted by this transaction.')).toBeVisible()
        const pager = within(scope.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {name: `last page, page ${AIRDROP_LAST}`})).toBeVisible()
        expect(pager.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const CrowdedBlock: StoryObj = {
    ...crowdedPage('logs'),
    play: all(cardsFit, async ({canvas}) =>
        expect(canvas.getAllByText(/^#\d+$/).map(n => n.textContent)).toEqual(['#9997', '#9998', '#9999', '#10000', '#10001', '#10002'])
    ),
}

const lpPool = pair(10, NUMN, {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals})
const labeledTx = evmTx(HEAD - 28, 0, {
    from: alice,
    to: WTMR.id,
    input: calldata(SELECTOR.transfer, lpPool.id, units(10, WTMR.decimals)),
    gasLimit: '80000',
    gasUsed: '51234',
    ...exit(EXIT.returned),
})
const labeledLogs = [
    evmLog(labeledTx, 0, {
        address: WTMR.id,
        topics: [TOPIC.transfer, topicOf(ZERO_ADDRESS), topicOf(lpPool.id)],
        data: `0x${word(units(10, WTMR.decimals))}`,
    }),
    evmLog(labeledTx, 1, {
        address: NUMN.address,
        topics: [TOPIC.transfer, topicOf(alice), topicOf(lpPool.id)],
        data: `0x${word(units(5, 18))}`,
    }),
]

export const LabeledAddresses: StoryObj = {
    ...txPage(labeledTx, {logs: labeledLogs, tokens: [WTMR, lpPool], contracts: [NUMN.address]}, LOGS_TAB),
    play: async ({canvasElement}) => {
        const card = canvasElement.querySelector('[data-slot=card]')!
        expectAddressForm(card)
        await expect(card).toHaveTextContent('wWTMR')
        await expect(card).toHaveTextContent('LP NUMN/wWTMR')
        const fromRow = [...card.querySelectorAll('div')].find(el => el.textContent === 'From')!.nextElementSibling!
        const toRow = [...card.querySelectorAll('div')].find(el => el.textContent === 'To')!.nextElementSibling!
        expect(fromRow.textContent).not.toContain('SC')
        expect(toRow.textContent).toContain('SC')

        const logs = tabPanel(canvasElement, 'Transaction')
        expectAddressForm(logs)
        await expect(logs).toHaveTextContent('Zero Address')
        await expect(logs).toHaveTextContent('NUMN (native)')
        await expect(logs).toHaveTextContent('wWTMR')
        await expect(logs).toHaveTextContent('LP NUMN/wWTMR')
        expectFits(...[...logs.querySelectorAll('a[href^="/address/"]')].map(link => link.closest('[data-slot=card] > *')!))
    },
}

const nftCol721 = nftCollection(0, 'ERC721')
const nftCol1155 = nftCollection(3, 'ERC1155')
const nftLogsTx = evmTx(HEAD - 29, 0, {from: alice, to: nftCol721.id, input: '0x42842e0e', gasLimit: '150000', gasUsed: '95000', ...exit(EXIT.returned)})
const nftEventLogs = [
    evmLog(nftLogsTx, 0, {
        address: nftCol721.id,
        topics: [TOPIC.transfer, topicOf(alice), topicOf(bob), `0x${word(42)}`],
        data: '0x',
    }),
    evmLog(nftLogsTx, 1, {
        address: nftCol1155.id,
        topics: [TOPIC.transferSingle, topicOf(alice), topicOf(alice), topicOf(bob)],
        data: `0x${word(7)}${word(25)}`,
    }),
]

// ERC721 4-topic Transfer and ERC1155 TransferSingle decode via builtin ABI without colliding with ERC20 Transfer
export const NftBuiltinEvents: StoryObj = {
    ...txPage(nftLogsTx, {logs: nftEventLogs, nftCollections: [nftCol721, nftCol1155]}, LOGS_TAB),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const cards = [...panel.querySelectorAll('[data-slot=card] > *')] as HTMLElement[]
        await expect(cards[0]).toHaveTextContent('Transfer')
        await expect(cards[0]).toHaveTextContent('tokenId')
        await expect(cards[0]).toHaveTextContent('42')
        await expect(cards[1]).toHaveTextContent('TransferSingle')
        await expect(cards[1]).toHaveTextContent('operator')
        await expect(cards[1]).toHaveTextContent('25')
        expectFits(...cards)
    },
}

// an absent tab query falls back to Event Logs on a logs-only tx and still decodes its logs
export const AbsentTabFallback: StoryObj = {
    ...txPage(call, {logs: [callTransfer.log]}, {tab: 'native'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const cards = [...panel.querySelectorAll<HTMLElement>('[data-slot=card] > *')]
        expect(cards).toHaveLength(1)
        await expect(within(cards[0]).getByText('#0')).toBeVisible()
        await expect(cards[0]).toHaveTextContent('Transfer')
        expect(within(panel).queryByText('No events emitted by this transaction.')).toBeNull()
    }),
}
