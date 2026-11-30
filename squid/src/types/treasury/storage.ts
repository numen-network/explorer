import {sts, Block, Bytes, Option, Result, StorageType, RuntimeCtx} from '../support'

export const approvals =  {
    /**
     *  DEPRECATED: associated with `spend_local` call and will be removed in May 2025.
     *  Refer to <https://github.com/paritytech/polkadot-sdk/pull/5961> for migration to `spend`.
     * 
     *  Proposal indices that have been approved but not yet awarded.
     */
    v100: new StorageType('Treasury.Approvals', 'Default', [], sts.array(() => sts.number())) as ApprovalsV100,
}

/**
 *  DEPRECATED: associated with `spend_local` call and will be removed in May 2025.
 *  Refer to <https://github.com/paritytech/polkadot-sdk/pull/5961> for migration to `spend`.
 * 
 *  Proposal indices that have been approved but not yet awarded.
 */
export interface ApprovalsV100  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): number[]
    get(block: Block): Promise<(number[] | undefined)>
}
