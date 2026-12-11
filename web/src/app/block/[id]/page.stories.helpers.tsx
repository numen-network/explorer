import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {NftTransferRow, TokenTransferRow, TransferRow} from '@/lib/gql'
import {HEAD} from '../../../../../mock/fixtures.js'
import {busy, GENESIS, heartbeat, mined, minedObject, timestampSet, topology, vestingPayout} from '../../../../../mock/fixtures/blocks.js'
import {tabPanel} from '../../../../.storybook/fit'
import {pageStory} from '../../../../.storybook/page'

type Mined = ReturnType<typeof mined>

const PAGE = 20

export const BUSY = busy(HEAD - 120)
export const QUIET = mined(HEAD - 300, [timestampSet])
// a payout batch raising thousands of events beside a heartbeat
export const AIRDROP = mined(HEAD - 500, [timestampSet, heartbeat, vestingPayout])

// the indexer holds a topology for every protocol the chain has mined under,
// and the block was mined under the newest
export function detail(
    b: Mined,
    {
        id = String(b.block.height),
        tab = '',
        page = 1,
        protocols = ['poscan-v1'],
        transfers = b.transfers as TransferRow[],
        tokenTransfers = b.tokenTransfers as TokenTransferRow[],
        nftTransfers = [] as NftTransferRow[],
        tokens = [] as object[],
        evmAddresses = [] as object[],
    }: {
        id?: string
        tab?: string
        page?: number
        protocols?: string[]
        transfers?: TransferRow[]
        tokenTransfers?: TokenTransferRow[]
        nftTransfers?: NftTransferRow[]
        tokens?: object[]
        evmAddresses?: object[]
    } = {}
) {
    const slice = <T,>(rows: T[]) => rows.slice((page - 1) * PAGE, page * PAGE)
    const blockCalls = b.calls as {pallet: string; method: string}[]
    const blockExtrinsics = b.extrinsics as {success: boolean}[]
    const callKinds = [...new Set(blockCalls.map(c => `${c.pallet}.${c.method}`))].map(id => {
        const [pallet, method] = id.split('.')
        return {id, pallet, method}
    })
    const data = {
        blocks: ({where}: {where?: {OR?: {hash_eq?: string; evmHash_eq?: string}[]}}) =>
            where?.OR ? (where.OR.some(w => w.hash_eq === b.block.hash.toLowerCase()) ? [b.block] : []) : [b.block],
        calls: blockCalls,
        callKinds,
        callsConnection: ({where}: {where?: {pallet_eq?: string}}) => ({
            totalCount: where?.pallet_eq ? blockCalls.filter(c => c.pallet === where.pallet_eq).length : blockCalls.length,
        }),
        extrinsics: slice(b.extrinsics),
        extrinsicsConnection: ({where}: {where?: {success_eq?: boolean}}) => ({
            totalCount: where?.success_eq === undefined ? blockExtrinsics.length : blockExtrinsics.filter(x => x.success === where.success_eq).length,
        }),
        transfers: slice(transfers),
        transfersConnection: {totalCount: transfers.length},
        tokenTransfers: slice(tokenTransfers),
        tokenTransfersConnection: {totalCount: tokenTransfers.length},
        nftTransfers: slice(nftTransfers),
        nftTransfersConnection: {totalCount: nftTransfers.length},
        events: slice(b.events),
        minedObjects: [minedObject(b.block.height, protocols.at(-1))],
        meshTopologies: protocols.map(topology),
        ...(tokens.length > 0 && {tokens}),
        ...(evmAddresses.length > 0 && {evmAddresses}),
    }
    return pageStory(data, {params: {id}, searchParams: {...(tab && {tab}), ...(page > 1 && {page: String(page)})}})
}

// genesis carries no extrinsic, event or log, so whichever tab it opens lists none
export const genesis = (tab = ''): StoryObj => ({
    ...pageStory({blocks: [GENESIS]}, {params: {id: '0'}, searchParams: tab ? {tab} : {}}),
    play: async ({canvasElement}) => expect(within(tabPanel(canvasElement, 'Block contents')).getByText('None')).toBeVisible(),
})
