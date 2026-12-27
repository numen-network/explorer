import type {StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse, type RequestHandler} from 'msw'
import {describeRemarks, dispatchErrorDoc, dispatchErrorName, withCallViews, withExtrinsicErrors} from '@/lib/args'
import type {ExtrinsicPreviewData, PreviewEvm} from '@/lib/extrinsicPreview'
import {extrinsicPath} from '@/lib/format'
import {PREVIEW_LIMIT, type CallRow, type ExtrinsicDetailRow, type ExtrinsicRow, type TokenTransferRow, type TransferRow} from '@/lib/gql'
import {HEAD, person} from '../../../mock/fixtures.js'
import {busy, callId, CHAIN_PROPS, evmTxHash, failedReferendumSubmission, mined, referendumSubmission, timestampSet, transfer} from '../../../mock/fixtures/blocks.js'
import {ExtrinsicsTable, type ExtrinsicsView} from './ExtrinsicsTable'
import {Card} from './ui/card'

const whale = (height: number) => transfer(height, {from: person(7), fee: 987_654_321_987_654_321_987_654n, tip: 1_234_567_891_234_567_891_234_567n})

export const BUSY = busy(HEAD - 120)
export const WHALE_BLOCK = mined(HEAD - 121, [timestampSet, whale])
export const SUBMIT_BLOCK = mined(HEAD - 122, [timestampSet, referendumSubmission])
export const FAILED_SUBMIT_BLOCK = mined(HEAD - 123, [timestampSet, failedReferendumSubmission])

export const ROWS = [...BUSY.extrinsics, WHALE_BLOCK.extrinsics[1]] as ExtrinsicRow[]

type Mined = ReturnType<typeof mined>

// one call under the root on a row of its own, the way a pallet filter lists it
function callRow({extrinsics, calls}: Mined, index: number, address: number[]): ExtrinsicRow {
    const x = extrinsics[index] as ExtrinsicRow
    const c = calls.find((c: Mined['calls'][number]) => c.id === callId(x.block.height, index, address))!
    return {...x, pallet: c.pallet, method: c.method, success: c.success, error: address.length === 0 ? x.error : null, leafCalls: null, call: {id: c.id, within: {pallet: x.pallet, method: x.method}}}
}

// a call that took effect inside a batch, and one a rolled back batch left without an outcome
export const CALL_ROWS = [callRow(SUBMIT_BLOCK, 1, [1]), callRow(FAILED_SUBMIT_BLOCK, 1, [0])]

export function previewFromBlock(scene: Mined, index: number, overrides: Partial<ExtrinsicPreviewData> = {}): ExtrinsicPreviewData {
    const x = scene.extrinsics[index] as ExtrinsicDetailRow
    const raised = scene.events.filter((e: {extrinsic?: {id: string} | null}) => e.extrinsic?.id === x.id)
    const tree = scene.calls
        .filter((c: {id: string}) => c.id === x.id || c.id.startsWith(`${x.id}-`))
        .map((c: CallRow) => ({...c, events: raised.filter((e: {call?: {id: string} | null}) => e.call?.id === c.id)}))
    const transfers = (scene.transfers as TransferRow[]).filter(t => t.extrinsic?.id === x.id)
    const tokenTransfers = (scene.tokenTransfers as TokenTransferRow[]).filter(t => t.extrinsic?.id === x.id)
    const remarks = tree.filter((c: CallRow) => c.pallet === 'System' && (c.method === 'remark' || c.method === 'remark_with_event'))
    const executed = raised.find((e: {pallet: string; method: string}) => e.pallet === 'Ethereum' && e.method === 'Executed')?.args as
        | {from: string; to: string; transactionHash: string}
        | undefined
    const evm: PreviewEvm | null = executed
        ? {
              id: executed.transactionHash ?? evmTxHash(x.block.height),
              from: executed.from,
              to: executed.to,
              contractAddress: null,
              value: '0',
              gasUsed: '51234',
              gasPrice: '1500000000000',
              success: true,
              error: null,
          }
        : null
    return {
        id: x.id,
        height: x.block.height,
        indexInBlock: x.indexInBlock,
        pallet: x.pallet,
        method: x.method,
        signer: x.signer,
        success: x.success ?? true,
        errorName: x.success === false ? dispatchErrorName(x.error, x.block.specVersion) : null,
        errorDoc: x.success === false ? dispatchErrorDoc(x.error, x.block.specVersion) : null,
        fee: x.fee,
        tip: x.tip,
        minerFee: x.minerFee,
        treasuryFee: x.treasuryFee,
        validatorPotFee: x.validatorPotFee,
        refTime: x.refTime,
        proofSize: x.proofSize,
        dispatchClass: x.dispatchClass,
        paysFee: x.paysFee,
        transfers: transfers.slice(0, PREVIEW_LIMIT),
        transferCount: transfers.length,
        transferVolume: String(transfers.reduce((sum, t) => sum + BigInt(t.amount), 0n)),
        tokenTransfers: tokenTransfers.slice(0, PREVIEW_LIMIT),
        tokenTransferCount: tokenTransfers.length,
        calls: withCallViews(tree.slice(0, PREVIEW_LIMIT)),
        callCount: tree.length,
        notes: describeRemarks(remarks),
        evm,
        ...overrides,
    }
}

export function previewHandler(map: Record<string, ExtrinsicPreviewData>, onFetch?: (id: string) => void): RequestHandler {
    return http.get('*/api/extrinsic/:id', ({params}) => {
        const id = String(params.id)
        onFetch?.(id)
        const hit = map[id]
        return hit ? HttpResponse.json(hit) : HttpResponse.json({error: 'not_found'}, {status: 404})
    })
}

export const allPreviews = (blocks: Mined[] = [BUSY, WHALE_BLOCK, SUBMIT_BLOCK, FAILED_SUBMIT_BLOCK]) =>
    Object.fromEntries(blocks.flatMap(b => b.extrinsics.map((x: ExtrinsicRow, i: number) => [extrinsicPath(x.id), previewFromBlock(b, i)])))

export const table = (view: ExtrinsicsView, rows: ExtrinsicRow[], msw: RequestHandler[] = [previewHandler(allPreviews())]): StoryObj => ({
    parameters: {msw},
    render: () => (
        <Card size="flush">
            <ExtrinsicsTable rows={withExtrinsicErrors(rows)} chain={CHAIN_PROPS} view={view} />
        </Card>
    ),
})
