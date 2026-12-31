import {sts, Result, Option, Bytes, BitSequence} from './support'

export interface SupersededStandardSet {
    record: GrandpaSetRecord
    lastSession: number
}

export const SupersededStandardSet: sts.Type<SupersededStandardSet> = sts.struct(() => {
    return  {
        record: GrandpaSetRecord,
        lastSession: sts.number(),
    }
})

export interface ForcedSetWindow {
    firstForcedSetId: bigint
    enactBlock: number
    supersededCount: number
    maxOffset: number
}

export const ForcedSetWindow: sts.Type<ForcedSetWindow> = sts.struct(() => {
    return  {
        firstForcedSetId: sts.bigint(),
        enactBlock: sts.number(),
        supersededCount: sts.number(),
        maxOffset: sts.number(),
    }
})

export interface StallPrevoteRecord {
    setId: bigint
    round: bigint
    targetNumber: number
    targetHash: H256
    isCanonical: boolean
    recordedAt: number
}

export type H256 = Bytes

export const StallPrevoteRecord: sts.Type<StallPrevoteRecord> = sts.struct(() => {
    return  {
        setId: sts.bigint(),
        round: sts.bigint(),
        targetNumber: sts.number(),
        targetHash: H256,
        isCanonical: sts.boolean(),
        recordedAt: sts.number(),
    }
})

export const H256 = sts.bytes()

export interface StateChallengeRecord {
    challengeBlock: number
    blockHash: H256
    digest: H256
    submittedAt: number
    challenged: boolean
}

export const StateChallengeRecord: sts.Type<StateChallengeRecord> = sts.struct(() => {
    return  {
        challengeBlock: sts.number(),
        blockHash: H256,
        digest: H256,
        submittedAt: sts.number(),
        challenged: sts.boolean(),
    }
})

export interface SessionValidatorInfo {
    grandpaId: Public
    paidWeight: bigint
    effectiveWeight: bigint
}

export type Public = Bytes

export const SessionValidatorInfo: sts.Type<SessionValidatorInfo> = sts.struct(() => {
    return  {
        grandpaId: Public,
        paidWeight: sts.bigint(),
        effectiveWeight: sts.bigint(),
    }
})

export const Public = sts.bytes()

export interface SessionSnapshot {
    sessionIndex: number
    startBlock: number
    seed: H256
    totalPaidWeight: bigint
    totalEffectiveWeight: bigint
    finalityAdvanced: boolean
    anchorCount: number
    isMigrationGrace: boolean
}

export const SessionSnapshot: sts.Type<SessionSnapshot> = sts.struct(() => {
    return  {
        sessionIndex: sts.number(),
        startBlock: sts.number(),
        seed: H256,
        totalPaidWeight: sts.bigint(),
        totalEffectiveWeight: sts.bigint(),
        finalityAdvanced: sts.boolean(),
        anchorCount: sts.number(),
        isMigrationGrace: sts.boolean(),
    }
})

export interface GrandpaSetRecord {
    sessionIndex: number
    effectiveBlock: number
    enactBlock: number
    endBlock?: (number | undefined)
    isForced: boolean
    totalWeight: bigint
    members: GrandpaSetMember[]
}

export interface GrandpaSetMember {
    authorityId: Public
    owner?: (AccountId32 | undefined)
    weight: bigint
}

export const GrandpaSetRecord: sts.Type<GrandpaSetRecord> = sts.struct(() => {
    return  {
        sessionIndex: sts.number(),
        effectiveBlock: sts.number(),
        enactBlock: sts.number(),
        endBlock: sts.option(() => sts.number()),
        isForced: sts.boolean(),
        totalWeight: sts.bigint(),
        members: sts.array(() => GrandpaSetMember),
    }
})

export const GrandpaSetMember: sts.Type<GrandpaSetMember> = sts.struct(() => {
    return  {
        authorityId: Public,
        owner: sts.option(() => AccountId32),
        weight: sts.bigint(),
    }
})

export interface AnchoredFinalityState {
    blockNumber: number
    blockHash: H256
    setId: bigint
    round: bigint
}

export const AnchoredFinalityState: sts.Type<AnchoredFinalityState> = sts.struct(() => {
    return  {
        blockNumber: sts.number(),
        blockHash: H256,
        setId: sts.bigint(),
        round: sts.bigint(),
    }
})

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
