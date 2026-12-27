import type {ArgNode, RemarkNote} from './args'
import type {AccountRef, CallRow, TokenHit, TokenTransferRow, TransferRow} from './gql'

export type PreviewCall = CallRow & {view: ArgNode | null}

export interface PreviewEvm {
    id: string
    from: string
    to: string | null
    contractAddress: string | null
    value: string
    gasUsed: string
    gasPrice: string
    success: boolean
    error: string | null
}

export interface ExtrinsicPreviewData {
    id: string
    height: number
    indexInBlock: number
    pallet: string
    method: string
    signer: AccountRef | null
    success: boolean
    errorName: string | null
    errorDoc: string | null
    fee: string | null
    tip: string | null
    minerFee: string
    treasuryFee: string
    validatorPotFee: string
    refTime: string
    proofSize: string
    dispatchClass: string
    paysFee: string
    transfers: TransferRow[]
    transferCount: number
    transferVolume: string
    tokenTransfers: TokenTransferRow[]
    tokenTransferCount: number
    calls: PreviewCall[]
    callCount: number
    notes: RemarkNote[]
    evm: PreviewEvm | null
    evmTokens?: TokenHit[]
    evmContracts?: string[]
}
