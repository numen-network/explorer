import {sts, Block, Bytes, Option, Result, StorageType, RuntimeCtx} from '../support'
import * as v100 from '../v100'

export const pendingChange =  {
    /**
     *  Pending change: (signaled at, scheduled change).
     */
    v100: new StorageType('Grandpa.PendingChange', 'Optional', [], v100.StoredPendingChange) as PendingChangeV100,
}

/**
 *  Pending change: (signaled at, scheduled change).
 */
export interface PendingChangeV100  {
    is(block: RuntimeCtx): boolean
    get(block: Block): Promise<(v100.StoredPendingChange | undefined)>
}

export const currentSetId =  {
    /**
     *  The number of changes (both in terms of keys and underlying economic responsibilities)
     *  in the "set" of Grandpa validators from genesis.
     */
    v100: new StorageType('Grandpa.CurrentSetId', 'Default', [], sts.bigint()) as CurrentSetIdV100,
}

/**
 *  The number of changes (both in terms of keys and underlying economic responsibilities)
 *  in the "set" of Grandpa validators from genesis.
 */
export interface CurrentSetIdV100  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): bigint
    get(block: Block): Promise<(bigint | undefined)>
}
