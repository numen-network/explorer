import {sts, Result, Option, Bytes, BitSequence} from './support'

export type AccountId32 = Bytes

export interface BondInfo {
    amount: bigint
    unlockBlock?: (number | undefined)
    status: ValidatorStatus
}

export type ValidatorStatus = ValidatorStatus_Active | ValidatorStatus_ExitRequested | ValidatorStatus_Kicked

export interface ValidatorStatus_Active {
    __kind: 'Active'
}

export interface ValidatorStatus_ExitRequested {
    __kind: 'ExitRequested'
}

export interface ValidatorStatus_Kicked {
    __kind: 'Kicked'
}

export const BondInfo: sts.Type<BondInfo> = sts.struct(() => {
    return  {
        amount: sts.bigint(),
        unlockBlock: sts.option(() => sts.number()),
        status: ValidatorStatus,
    }
})

export const ValidatorStatus: sts.Type<ValidatorStatus> = sts.closedEnum(() => {
    return  {
        Active: sts.unit(),
        ExitRequested: sts.unit(),
        Kicked: sts.unit(),
    }
})

export const AccountId32 = sts.bytes()
