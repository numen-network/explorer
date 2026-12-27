import {sts, Block, Bytes, Option, Result, StorageType, RuntimeCtx} from '../support'

export const burnUntil =  {
    /**
     *  Block height at which the post-upgrade quarter-reward burn ends.
     */
    v10400: new StorageType('BlockReward.BurnUntil', 'Default', [], sts.number()) as BurnUntilV10400,
}

/**
 *  Block height at which the post-upgrade quarter-reward burn ends.
 */
export interface BurnUntilV10400  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): number
    get(block: Block): Promise<(number | undefined)>
}
