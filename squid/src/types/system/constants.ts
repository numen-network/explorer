import {sts, Block, Bytes, Option, Result, ConstantType, RuntimeCtx} from '../support'
import * as v100 from '../v100'

export const blockWeights =  {
    /**
     *  Block & extrinsics weights: base values and limits.
     */
    v100: new ConstantType(
        'System.BlockWeights',
        v100.BlockWeights
    ),
}

export const blockLength =  {
    /**
     *  The maximum length of a block (in bytes).
     */
    v100: new ConstantType(
        'System.BlockLength',
        v100.BlockLength
    ),
}
