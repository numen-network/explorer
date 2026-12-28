import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {fmtInt} from '@/lib/format'
import {chainInfo, HEAD, numn} from '../../../../../mock/fixtures.js'
import {GENESIS, mined, signedCall, timestampSet, topology, transfer} from '../../../../../mock/fixtures/blocks.js'
import {all, cardsFit, drawnCanvases, drawnFaces, expectDotsBetweenFacts, expectInContentBox, expectNoHangingDots, expectShortHashes, expectTimesFit, expectWholeWords} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import BlockPage from './page'
import {AIRDROP, BUSY, QUIET, detail} from './page.stories.helpers'

export default {title: 'Pages/Block/Overview', ...pageMeta(BlockPage)}

const FRESH = mined(chainInfo.finalizedHead + 1, [timestampSet, transfer])
const FEE_ONLY = mined(HEAD - 200, [timestampSet, transfer], {traits: {reward: '0'}})
const operationalRemark = (height: number) => signedCall(height, 'System.remark', {remark: '0x'}, {refTime: 500_000_000_000, proofSize: 8_000, dispatchClass: 'Operational'})
const ALL_CLASSES = mined(HEAD - 40, [timestampSet, transfer, operationalRemark])

const whale = (height: number) => transfer(height, {fee: 987_654_321_987_654_321_987_654n, tip: 1_234_567_891_234_567_891_234_567n})
const EXTREME = mined(987_654_321, [timestampSet, whale], {traits: {difficulty: (2n ** 128n - 1n).toString(), timestamp: '2026-11-20T12:00:00.000Z'}})

// genesis carries no timestamp inherent, so its timestamp row shows the
// network's genesis time from the explorer's config
export const Genesis: StoryObj = {
    ...pageStory({blocks: [GENESIS]}, {params: {id: '0'}}),
    play: all(cardsFit, async ({canvas, userEvent}) => {
        const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
        const nav = within(canvas.getByRole('navigation', {name: 'Block'}))
        const noPrev = nav.getByRole('link', {name: 'No previous block'})
        await expect(noPrev).toHaveAttribute('aria-disabled', 'true')
        await expect(noPrev).not.toHaveAttribute('href')
        await expect(nav.getByRole('link', {name: 'Next block'})).toHaveAttribute('href', '/block/1')
        await userEvent.hover(noPrev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No previous block')
        await expect(canvas.getByText('object not indexed')).toBeVisible()
        await expect(value('Parent')).toHaveTextContent('—')
        await expect(value('Miner')).toHaveTextContent('—')
        await expect(value('Reward')).toHaveTextContent('—')
        await expect(value('Nonce')).toHaveTextContent('—')
        await expect(value('Work hash')).toHaveTextContent('—')
        expect(canvas.queryByText('Fees to treasury')).toBeNull()
        await expect(value('Timestamp').textContent).toContain('| 2026-09-14 01:00:00 (UTC)')
        await expect(value('Calls')).toHaveTextContent('0 calls')
        await expect(value('Calls')).toHaveTextContent('0 extrinsics')
        await expect(value('Calls')).toHaveTextContent('0 events')
        await expect(value('Calls')).not.toHaveTextContent('Failed')
        await expect(canvas.getByRole('img', {name: 'Calls by pallet'}).children).toHaveLength(0)
        await expect(value('Weight')).toHaveTextContent('0 ref_time')
        await expect(value('Weight')).toHaveTextContent('0.00% (Upper limit 2,000,000,000,000)')
        await expect(value('Weight')).not.toHaveTextContent(/Normal|Operational|Mandatory|proof_size/)
        await expect(canvas.getByRole('progressbar', {name: 'Block weight'}).children).toHaveLength(0)
        await expect(value('Block size')).toHaveTextContent('99 bytes')
        await expect(value('Block size')).toHaveTextContent('<0.01% (Upper limit 5,242,880 bytes)')
        await expect(canvas.getByRole('progressbar', {name: 'Block size'}).firstElementChild!.getBoundingClientRect().width).toBe(4)
    }),
}

// a network the config has no genesis time for, like the testnet, leaves the empty mark
export const GenesisUnconfigured: StoryObj = {
    ...pageStory({blocks: [GENESIS], chainInfos: [{...chainInfo, evmChainId: 320261}]}, {params: {id: '0'}}),
    play: async ({canvas}) => expect(canvas.getByText('Timestamp').nextElementSibling!.textContent).toBe('—'),
}

// the object keeps to its card, clear of the padding, under its shortened hash
export const ObjectFit: StoryObj = {
    ...detail(BUSY),
    play: async ({canvas, canvasElement}) => {
        const [object] = await drawnCanvases(canvasElement, 1)
        expectInContentBox(object.closest('[data-slot=card]')!, object)
        expectShortHashes(canvas.getByText(/^OBJ /).textContent!)
    },
}

export const Confirming: StoryObj = {
    ...detail(FRESH),
    play: async ({canvas, userEvent}) => {
        await expect(canvas.getByText('Confirming')).toBeVisible()
        const nav = within(canvas.getByRole('navigation', {name: 'Block'}))
        const prev = nav.getByRole('link', {name: 'Previous block'})
        await expect(prev).toHaveAttribute('href', `/block/${FRESH.block.height - 1}`)
        await expect(nav.getByRole('link', {name: 'Next block'})).toHaveAttribute('href', `/block/${FRESH.block.height + 1}`)
        await userEvent.hover(prev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Previous block')
    },
}

// the badge reads the chain heads, whatever the block row itself says
export const FinalizedHead: StoryObj = {...detail(mined(chainInfo.finalizedHead, [timestampSet], {traits: {finalized: false}})), play: async ({canvas}) => expect(canvas.getByText('Finalized')).toBeVisible()}

export const FeeOnlyReward: StoryObj = {
    ...detail(FEE_ONLY),
    play: all(cardsFit, async ({canvas}) => {
        const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
        await expect(value('Reward')).toHaveTextContent(/^0\.001312418 NUMN$/)
        await expect(value('Fees to treasury')).toHaveTextContent(/^0\.005249672 NUMN$/)
    }),
}

export const ByHash: StoryObj = {
    ...detail(QUIET, {id: QUIET.block.hash}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByRole('heading', {name: `Block #${fmtInt(QUIET.block.height)}`})).toBeVisible()
        const tabs = within(canvas.getByRole('navigation', {name: 'Block contents'}))
        await expect(tabs.getByRole('link', {name: /^Events/})).toHaveAttribute('href', `/block/${QUIET.block.hash}?tab=events`)
        const nav = within(canvas.getByRole('navigation', {name: 'Block'}))
        await expect(nav.getByRole('link', {name: 'Previous block'})).toHaveAttribute('href', `/block/${QUIET.block.height - 1}`)
    }),
}

export const ExtremeValues: StoryObj = {
    ...detail(EXTREME),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
        await expect(canvas.getByRole('heading', {name: 'Block #987,654,321'})).toBeVisible()
        await expect(value('Difficulty')).toHaveTextContent('340,282,366,920,938,463,463,374,607,431,768,211,455')
        await expect(value('Reward')).toHaveTextContent('16 NUMN + 1,432,098.755632098755632097 NUMN')
        await expect(value('Fees to treasury')).toHaveTextContent('790,123.457590123457590124 NUMN')
        expectTimesFit(canvasElement)
        expectNoHangingDots(canvasElement)
    }),
}

// an upgraded chain holds both topologies, and the object draws on its own protocol's
export const UpgradedProtocol: StoryObj = {
    ...detail(QUIET, {protocols: ['poscan-v1', 'poscan-v2']}),
    play: async ({canvasElement}) => expect(await drawnFaces(canvasElement, 1)).toEqual([topology('poscan-v2').faceCount]),
}

export const ThousandsOfEvents: StoryObj = {
    ...detail(AIRDROP),
    play: async ({canvas}) => {
        const calls = canvas.getByText('Calls').nextElementSibling as HTMLElement
        await expect(calls).toHaveTextContent('529 calls')
        await expect(calls).toHaveTextContent('3 extrinsics')
        await expect(calls).toHaveTextContent('3,694 events')
        await expect(calls).toHaveTextContent('Vesting 526')
    },
}

export const SinglePalletCall: StoryObj = {
    ...detail(QUIET),
    play: all(cardsFit, async ({canvas}) => {
        const value = (label: string) => canvas.getByText(label).nextElementSibling as HTMLElement
        await expect(value('Reward')).toHaveTextContent(/^16 NUMN$/)
        expect(canvas.queryByText('Fees to treasury')).toBeNull()
        const calls = value('Calls')
        await expect(calls).toHaveTextContent('1 call')
        await expect(calls).toHaveTextContent('1 extrinsic')
        await expect(calls).toHaveTextContent(`${QUIET.block.eventCount} events`)
        await expect(calls).not.toHaveTextContent('Failed')
        await expect(calls).toHaveTextContent('Timestamp 1')
        await expect(canvas.getByRole('img', {name: 'Calls by pallet'}).querySelectorAll('[data-slot=segment]')).toHaveLength(1)
    }),
}

export const CallBreakdown: StoryObj = {
    ...detail(BUSY),
    play: all(cardsFit, async ({canvas, userEvent}) => {
        const calls = canvas.getByText('Calls').nextElementSibling as HTMLElement
        await expect(calls).toHaveTextContent(`${BUSY.calls.length} calls`)
        await expect(calls).toHaveTextContent(`${BUSY.extrinsics.length} extrinsics`)
        await expect(calls).toHaveTextContent('(Failed 1)')
        await expect(calls).toHaveTextContent(`${BUSY.block.eventCount} events`)
        await expect(calls).toHaveTextContent('Balances 14')
        await expect(calls).toHaveTextContent('Utility 4')
        await expect(calls).toHaveTextContent('Referenda 2')
        await expect(calls).toHaveTextContent('Others 5')

        const bar = canvas.getByRole('img', {name: 'Calls by pallet'})
        await expect(bar.querySelectorAll('[data-slot=segment]')).toHaveLength(6)

        expectNoHangingDots(calls)
        expectDotsBetweenFacts(calls)
        expectWholeWords(calls)

        await userEvent.hover(within(calls).getByText(`${BUSY.calls.length} calls`))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Calls contained in this block')

        await userEvent.hover(bar)
        const barTip = await screen.findByRole('tooltip')
        await expect(barTip).toHaveTextContent('Balances1451.85%')
        await expect(barTip).toHaveTextContent('Timestamp13.70%')

        await userEvent.hover(within(calls).getByText('Others 5'))
        const othersTip = await screen.findByRole('tooltip')
        await expect(othersTip).toHaveTextContent('Timestamp13.70%')
        await expect(othersTip).not.toHaveTextContent('Balances')
    }),
}

export const WeightAndSize: StoryObj = {
    ...detail(ALL_CLASSES),
    play: all(cardsFit, async ({canvas, userEvent}) => {
        const weight = canvas.getByText('Weight').nextElementSibling as HTMLElement
        const size = canvas.getByText('Block size').nextElementSibling as HTMLElement

        await expect(weight).toHaveTextContent('500,540,070,000 ref_time')
        await expect(weight).toHaveTextContent('25.02% (Upper limit 2,000,000,000,000)')
        await expect(weight).toHaveTextContent('Normal 291,005,000')
        await expect(weight).toHaveTextContent('Operational 500,000,000,000')
        await expect(weight).toHaveTextContent('Mandatory 249,065,000')
        await expect(weight).toHaveTextContent('13,086 proof_size')

        await expect(size).toHaveTextContent(`${ALL_CLASSES.block.size} bytes`)
        await expect(size).toHaveTextContent('(Upper limit 5,242,880 bytes)')

        expectNoHangingDots(weight)
        expectDotsBetweenFacts(weight)
        expectNoHangingDots(size)
        expectDotsBetweenFacts(size)
        expectWholeWords(weight, size)

        await userEvent.hover(within(weight).getByText('500,540,070,000'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Total weight consumed in this block')
        await userEvent.hover(within(size).getByText(`${ALL_CLASSES.block.size} bytes`))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Bytes contained in this block')
    }),
}

export const SplitReward: StoryObj = {
    ...detail({...QUIET, block: {...QUIET.block, specVersion: 10400, reward: numn(20), validatorPotReward: numn(10), minerFees: numn(0.027), treasuryFees: '0', validatorPotFees: numn(0.1)}}),
    play: all(cardsFit, async ({canvas}) => {
        const reward = canvas.getByText('Block reward').nextElementSibling!
        expect(reward.firstElementChild).toHaveTextContent(/^40 NUMN$/)
        expect(reward).toHaveTextContent('20 NUMN to miner')
        expect(reward).toHaveTextContent('10 NUMN to validator pot')
        expect(reward).toHaveTextContent('10 NUMN burned')
        const fees = canvas.getByText('Fees & tips').nextElementSibling!
        expect(fees).toHaveTextContent('0.127 NUMN')
        expect(fees).not.toHaveTextContent('burned')
        expect(canvas.queryByText('Fees to treasury')).toBeNull()
    }),
}

export const SplitRewardAfterHalving: StoryObj = {
    ...detail(mined(12_500_000, [timestampSet], {traits: {specVersion: 10400, reward: numn(10), validatorPotReward: numn(10)}})),
    play: all(cardsFit, async ({canvas}) => {
        const reward = canvas.getByText('Block reward').nextElementSibling!
        expect(reward.firstElementChild).toHaveTextContent(/^20 NUMN$/)
        expect(reward).toHaveTextContent('10 NUMN to miner10 NUMN to validator pot0 NUMN burned')
    }),
}
