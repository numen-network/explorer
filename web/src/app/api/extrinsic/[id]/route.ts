import {describeRemarks, dispatchErrorDoc, dispatchErrorName, withCallViews} from '@/lib/args'
import {markArgs} from '@/lib/argMarks'
import {evmFailure, evmRevertReason, exitDetail} from '@/lib/evm'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import type {ExtrinsicPreviewData, PreviewEvm} from '@/lib/extrinsicPreview'
import {evmLabels, extrinsicPreview} from '@/lib/gql'
import {parseCanonicalId} from '@/lib/route'
import {loadRuntimes} from '@/lib/runtime'

export async function GET(_request: Request, context: {params: Promise<{id: string}>}) {
    const {id} = await context.params
    const canonical = parseCanonicalId(decodeURIComponent(id))
    if (!canonical) return Response.json({error: 'invalid'}, {status: 400})

    await loadRuntimes()
    const data = await extrinsicPreview(canonical[0], canonical[1])
    const x = data.extrinsics[0]
    if (!x) return Response.json({error: 'not_found'}, {status: 404})

    const calls = withCallViews(data.calls)
    const rawEvm = data.evm[0]
    const evmLabelIds = uniqueEvmAddresses([
        rawEvm?.from,
        rawEvm?.to,
        rawEvm?.contractAddress,
        ...data.tokenTransfers.flatMap(t => [t.from, t.to]),
    ])
    const [, labels] = await Promise.all([markArgs(calls.map(c => c.view)), evmLabels(evmLabelIds)])
    const notes = describeRemarks(data.remarks)

    let evm: PreviewEvm | null = null
    if (rawEvm) {
        const detail = rawEvm.exitReason != null ? exitDetail(rawEvm.exitReason) : dispatchErrorName(rawEvm.dispatchError, rawEvm.block.specVersion)
        const error = rawEvm.success ? null : (evmRevertReason(data.evmExecuted[0]?.args?.extraData) ?? `${evmFailure(rawEvm)}${detail ? ` · ${detail}` : ''}`)
        evm = {
            id: rawEvm.id,
            from: rawEvm.from,
            to: rawEvm.to,
            contractAddress: rawEvm.contractAddress,
            value: rawEvm.value,
            gasUsed: rawEvm.gasUsed,
            gasPrice: rawEvm.gasPrice,
            success: rawEvm.success,
            error,
        }
    }

    const body: ExtrinsicPreviewData = {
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
        transfers: data.transfers,
        transferCount: x.transferCount,
        transferVolume: x.transferVolume,
        tokenTransfers: data.tokenTransfers,
        tokenTransferCount: data.tokenTransferCount.totalCount,
        calls,
        callCount: data.callCount.totalCount,
        notes,
        evm,
        evmTokens: labels.tokens,
        evmContracts: labels.contracts,
    }

    return Response.json(body, {headers: {'cache-control': 'no-store'}})
}
