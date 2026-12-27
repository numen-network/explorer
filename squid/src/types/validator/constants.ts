import {sts, Block, Bytes, Option, Result, ConstantType, RuntimeCtx} from '../support'
import * as v10400 from '../v10400'

export const sessionPeriod =  {
    /**
     *  Session period used for periodic session rotation.
     */
    v100: new ConstantType(
        'Validator.SessionPeriod',
        sts.number()
    ),
}

export const sessionOffset =  {
    /**
     *  Delay before the first session starts.
     */
    v100: new ConstantType(
        'Validator.SessionOffset',
        sts.number()
    ),
}

export const bondEscrow =  {
    /**
     *  Dedicated escrow account holding all bonded validator funds.
     */
    v10400: new ConstantType(
        'Validator.BondEscrow',
        v10400.AccountId32
    ),
}

export const rewardPot =  {
    /**
     *  Account holding block rewards and transaction fees for session payout.
     */
    v10400: new ConstantType(
        'Validator.RewardPot',
        v10400.AccountId32
    ),
}
