import {sts, Block, Bytes, Option, Result, StorageType, RuntimeCtx} from '../support'
import * as v100 from '../v100'
import * as v10400 from '../v10400'

export const validatorLocks =  {
    /**
     *  Active validator lock records, keyed by account.
     */
    v100: new StorageType('Validator.ValidatorLocks', 'Optional', [v100.AccountId32], v100.LockInfo) as ValidatorLocksV100,
}

/**
 *  Active validator lock records, keyed by account.
 */
export interface ValidatorLocksV100  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key: v100.AccountId32): Promise<(v100.LockInfo | undefined)>
    getMany(block: Block, keys: v100.AccountId32[]): Promise<(v100.LockInfo | undefined)[]>
    getKeys(block: Block): Promise<v100.AccountId32[]>
    getKeys(block: Block, key: v100.AccountId32): Promise<v100.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<v100.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block, key: v100.AccountId32): AsyncIterable<v100.AccountId32[]>
    getPairs(block: Block): Promise<[k: v100.AccountId32, v: (v100.LockInfo | undefined)][]>
    getPairs(block: Block, key: v100.AccountId32): Promise<[k: v100.AccountId32, v: (v100.LockInfo | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: v100.AccountId32, v: (v100.LockInfo | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: v100.AccountId32): AsyncIterable<[k: v100.AccountId32, v: (v100.LockInfo | undefined)][]>
}

export const desiredValidators =  {
    /**
     *  Validators currently selected for the active session. Updated at every session boundary.
     */
    v100: new StorageType('Validator.DesiredValidators', 'Default', [], sts.array(() => v100.AccountId32)) as DesiredValidatorsV100,
}

/**
 *  Validators currently selected for the active session. Updated at every session boundary.
 */
export interface DesiredValidatorsV100  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): v100.AccountId32[]
    get(block: Block): Promise<(v100.AccountId32[] | undefined)>
}

export const stakeExemptAccounts =  {
    /**
     *  Accounts allowed to join the validator set without locking stake.
     *  Consulted only when a candidate joins via `lock`; validators already
     *  in the set keep the amount recorded at join time.
     */
    v100: new StorageType('Validator.StakeExemptAccounts', 'Optional', [v100.AccountId32], sts.unit()) as StakeExemptAccountsV100,
}

/**
 *  Accounts allowed to join the validator set without locking stake.
 *  Consulted only when a candidate joins via `lock`; validators already
 *  in the set keep the amount recorded at join time.
 */
export interface StakeExemptAccountsV100  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key: v100.AccountId32): Promise<(null | undefined)>
    getMany(block: Block, keys: v100.AccountId32[]): Promise<(null | undefined)[]>
    getKeys(block: Block): Promise<v100.AccountId32[]>
    getKeys(block: Block, key: v100.AccountId32): Promise<v100.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<v100.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block, key: v100.AccountId32): AsyncIterable<v100.AccountId32[]>
    getPairs(block: Block): Promise<[k: v100.AccountId32, v: (null | undefined)][]>
    getPairs(block: Block, key: v100.AccountId32): Promise<[k: v100.AccountId32, v: (null | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: v100.AccountId32, v: (null | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: v100.AccountId32): AsyncIterable<[k: v100.AccountId32, v: (null | undefined)][]>
}

export const rejoinCooldown =  {
    /**
     *  Rejoin cooldown deadline per account (block number).
     */
    v100: new StorageType('Validator.RejoinCooldown', 'Optional', [v100.AccountId32], sts.number()) as RejoinCooldownV100,
}

/**
 *  Rejoin cooldown deadline per account (block number).
 */
export interface RejoinCooldownV100  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key: v100.AccountId32): Promise<(number | undefined)>
    getMany(block: Block, keys: v100.AccountId32[]): Promise<(number | undefined)[]>
    getKeys(block: Block): Promise<v100.AccountId32[]>
    getKeys(block: Block, key: v100.AccountId32): Promise<v100.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<v100.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block, key: v100.AccountId32): AsyncIterable<v100.AccountId32[]>
    getPairs(block: Block): Promise<[k: v100.AccountId32, v: (number | undefined)][]>
    getPairs(block: Block, key: v100.AccountId32): Promise<[k: v100.AccountId32, v: (number | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: v100.AccountId32, v: (number | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: v100.AccountId32): AsyncIterable<[k: v100.AccountId32, v: (number | undefined)][]>
}

export const offlineSessionCount =  {
    /**
     *  Consecutive offline session count per account.
     */
    v100: new StorageType('Validator.OfflineSessionCount', 'Default', [v100.AccountId32], sts.number()) as OfflineSessionCountV100,
}

/**
 *  Consecutive offline session count per account.
 */
export interface OfflineSessionCountV100  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): number
    get(block: Block, key: v100.AccountId32): Promise<(number | undefined)>
    getMany(block: Block, keys: v100.AccountId32[]): Promise<(number | undefined)[]>
    getKeys(block: Block): Promise<v100.AccountId32[]>
    getKeys(block: Block, key: v100.AccountId32): Promise<v100.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<v100.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block, key: v100.AccountId32): AsyncIterable<v100.AccountId32[]>
    getPairs(block: Block): Promise<[k: v100.AccountId32, v: (number | undefined)][]>
    getPairs(block: Block, key: v100.AccountId32): Promise<[k: v100.AccountId32, v: (number | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: v100.AccountId32, v: (number | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: v100.AccountId32): AsyncIterable<[k: v100.AccountId32, v: (number | undefined)][]>
}

export const validatorBonds =  {
    /**
     *  Escrowed bond records keyed by validator account.
     */
    v10400: new StorageType('Validator.ValidatorBonds', 'Optional', [v10400.AccountId32], v10400.BondInfo) as ValidatorBondsV10400,
}

/**
 *  Escrowed bond records keyed by validator account.
 */
export interface ValidatorBondsV10400  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key: v10400.AccountId32): Promise<(v10400.BondInfo | undefined)>
    getMany(block: Block, keys: v10400.AccountId32[]): Promise<(v10400.BondInfo | undefined)[]>
    getKeys(block: Block): Promise<v10400.AccountId32[]>
    getKeys(block: Block, key: v10400.AccountId32): Promise<v10400.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<v10400.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block, key: v10400.AccountId32): AsyncIterable<v10400.AccountId32[]>
    getPairs(block: Block): Promise<[k: v10400.AccountId32, v: (v10400.BondInfo | undefined)][]>
    getPairs(block: Block, key: v10400.AccountId32): Promise<[k: v10400.AccountId32, v: (v10400.BondInfo | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: v10400.AccountId32, v: (v10400.BondInfo | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: v10400.AccountId32): AsyncIterable<[k: v10400.AccountId32, v: (v10400.BondInfo | undefined)][]>
}

export const totalBondedEscrow =  {
    /**
     *  Sum of all escrowed bond balances tracked across [`ValidatorBonds`].
     */
    v10400: new StorageType('Validator.TotalBondedEscrow', 'Default', [], sts.bigint()) as TotalBondedEscrowV10400,
}

/**
 *  Sum of all escrowed bond balances tracked across [`ValidatorBonds`].
 */
export interface TotalBondedEscrowV10400  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): bigint
    get(block: Block): Promise<(bigint | undefined)>
}

export const anchoredFinality =  {
    /**
     *  Highest finality block, hash, set ID, and round proven on-chain via GRANDPA commits.
     */
    v10400: new StorageType('Validator.AnchoredFinality', 'Default', [], v10400.AnchoredFinalityState) as AnchoredFinalityV10400,
}

/**
 *  Highest finality block, hash, set ID, and round proven on-chain via GRANDPA commits.
 */
export interface AnchoredFinalityV10400  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): v10400.AnchoredFinalityState
    get(block: Block): Promise<(v10400.AnchoredFinalityState | undefined)>
}

export const stalledSessions =  {
    /**
     *  Consecutive completed sessions with zero newly anchored finality progress.
     */
    v10400: new StorageType('Validator.StalledSessions', 'Default', [], sts.number()) as StalledSessionsV10400,
}

/**
 *  Consecutive completed sessions with zero newly anchored finality progress.
 */
export interface StalledSessionsV10400  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): number
    get(block: Block): Promise<(number | undefined)>
}

export const grandpaAuthoritySets =  {
    /**
     *  GRANDPA authority set membership, weights, and enactment bounds indexed by `SetId`.
     */
    v10400: new StorageType('Validator.GrandpaAuthoritySets', 'Optional', [sts.bigint()], v10400.GrandpaSetRecord) as GrandpaAuthoritySetsV10400,
}

/**
 *  GRANDPA authority set membership, weights, and enactment bounds indexed by `SetId`.
 */
export interface GrandpaAuthoritySetsV10400  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key: bigint): Promise<(v10400.GrandpaSetRecord | undefined)>
    getMany(block: Block, keys: bigint[]): Promise<(v10400.GrandpaSetRecord | undefined)[]>
    getKeys(block: Block): Promise<bigint[]>
    getKeys(block: Block, key: bigint): Promise<bigint[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<bigint[]>
    getKeysPaged(pageSize: number, block: Block, key: bigint): AsyncIterable<bigint[]>
    getPairs(block: Block): Promise<[k: bigint, v: (v10400.GrandpaSetRecord | undefined)][]>
    getPairs(block: Block, key: bigint): Promise<[k: bigint, v: (v10400.GrandpaSetRecord | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: bigint, v: (v10400.GrandpaSetRecord | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: bigint): AsyncIterable<[k: bigint, v: (v10400.GrandpaSetRecord | undefined)][]>
}

export const currentSessionSnapshot =  {
    /**
     *  Frozen metadata and finality progress state for the currently sitting session.
     */
    v10400: new StorageType('Validator.CurrentSessionSnapshot', 'Optional', [], v10400.SessionSnapshot) as CurrentSessionSnapshotV10400,
}

/**
 *  Frozen metadata and finality progress state for the currently sitting session.
 */
export interface CurrentSessionSnapshotV10400  {
    is(block: RuntimeCtx): boolean
    get(block: Block): Promise<(v10400.SessionSnapshot | undefined)>
}

export const sessionValidators =  {
    /**
     *  Frozen per-validator keys and weights for the currently sitting session.
     */
    v10400: new StorageType('Validator.SessionValidators', 'Optional', [v10400.AccountId32], v10400.SessionValidatorInfo) as SessionValidatorsV10400,
}

/**
 *  Frozen per-validator keys and weights for the currently sitting session.
 */
export interface SessionValidatorsV10400  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key: v10400.AccountId32): Promise<(v10400.SessionValidatorInfo | undefined)>
    getMany(block: Block, keys: v10400.AccountId32[]): Promise<(v10400.SessionValidatorInfo | undefined)[]>
    getKeys(block: Block): Promise<v10400.AccountId32[]>
    getKeys(block: Block, key: v10400.AccountId32): Promise<v10400.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<v10400.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block, key: v10400.AccountId32): AsyncIterable<v10400.AccountId32[]>
    getPairs(block: Block): Promise<[k: v10400.AccountId32, v: (v10400.SessionValidatorInfo | undefined)][]>
    getPairs(block: Block, key: v10400.AccountId32): Promise<[k: v10400.AccountId32, v: (v10400.SessionValidatorInfo | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: v10400.AccountId32, v: (v10400.SessionValidatorInfo | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: v10400.AccountId32): AsyncIterable<[k: v10400.AccountId32, v: (v10400.SessionValidatorInfo | undefined)][]>
}

export const votedThisSession =  {
    /**
     *  Sitting validators with a verified GRANDPA vote recorded during the current session.
     */
    v10400: new StorageType('Validator.VotedThisSession', 'Optional', [v10400.AccountId32], sts.unit()) as VotedThisSessionV10400,
}

/**
 *  Sitting validators with a verified GRANDPA vote recorded during the current session.
 */
export interface VotedThisSessionV10400  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key: v10400.AccountId32): Promise<(null | undefined)>
    getMany(block: Block, keys: v10400.AccountId32[]): Promise<(null | undefined)[]>
    getKeys(block: Block): Promise<v10400.AccountId32[]>
    getKeys(block: Block, key: v10400.AccountId32): Promise<v10400.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<v10400.AccountId32[]>
    getKeysPaged(pageSize: number, block: Block, key: v10400.AccountId32): AsyncIterable<v10400.AccountId32[]>
    getPairs(block: Block): Promise<[k: v10400.AccountId32, v: (null | undefined)][]>
    getPairs(block: Block, key: v10400.AccountId32): Promise<[k: v10400.AccountId32, v: (null | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: v10400.AccountId32, v: (null | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: v10400.AccountId32): AsyncIterable<[k: v10400.AccountId32, v: (null | undefined)][]>
}

export const stateProofs =  {
    /**
     *  Submitted 128-step state-tree challenge digests awaiting dispute window expiry.
     */
    v10400: new StorageType('Validator.StateProofs', 'Optional', [sts.number(), sts.tuple(() => [sts.number(), v10400.AccountId32])], v10400.StateChallengeRecord) as StateProofsV10400,
}

/**
 *  Submitted 128-step state-tree challenge digests awaiting dispute window expiry.
 */
export interface StateProofsV10400  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key1: number, key2: [number, v10400.AccountId32]): Promise<(v10400.StateChallengeRecord | undefined)>
    getMany(block: Block, keys: [number, [number, v10400.AccountId32]][]): Promise<(v10400.StateChallengeRecord | undefined)[]>
    getKeys(block: Block): Promise<[number, [number, v10400.AccountId32]][]>
    getKeys(block: Block, key1: number): Promise<[number, [number, v10400.AccountId32]][]>
    getKeys(block: Block, key1: number, key2: [number, v10400.AccountId32]): Promise<[number, [number, v10400.AccountId32]][]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<[number, [number, v10400.AccountId32]][]>
    getKeysPaged(pageSize: number, block: Block, key1: number): AsyncIterable<[number, [number, v10400.AccountId32]][]>
    getKeysPaged(pageSize: number, block: Block, key1: number, key2: [number, v10400.AccountId32]): AsyncIterable<[number, [number, v10400.AccountId32]][]>
    getPairs(block: Block): Promise<[k: [number, [number, v10400.AccountId32]], v: (v10400.StateChallengeRecord | undefined)][]>
    getPairs(block: Block, key1: number): Promise<[k: [number, [number, v10400.AccountId32]], v: (v10400.StateChallengeRecord | undefined)][]>
    getPairs(block: Block, key1: number, key2: [number, v10400.AccountId32]): Promise<[k: [number, [number, v10400.AccountId32]], v: (v10400.StateChallengeRecord | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: [number, [number, v10400.AccountId32]], v: (v10400.StateChallengeRecord | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key1: number): AsyncIterable<[k: [number, [number, v10400.AccountId32]], v: (v10400.StateChallengeRecord | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key1: number, key2: [number, v10400.AccountId32]): AsyncIterable<[k: [number, [number, v10400.AccountId32]], v: (v10400.StateChallengeRecord | undefined)][]>
}

export const stallPrevotes =  {
    /**
     *  Verified stall-mode GRANDPA prevotes keyed by `(session_index, validator)`.
     */
    v10400: new StorageType('Validator.StallPrevotes', 'Optional', [sts.number(), v10400.AccountId32], v10400.StallPrevoteRecord) as StallPrevotesV10400,
}

/**
 *  Verified stall-mode GRANDPA prevotes keyed by `(session_index, validator)`.
 */
export interface StallPrevotesV10400  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key1: number, key2: v10400.AccountId32): Promise<(v10400.StallPrevoteRecord | undefined)>
    getMany(block: Block, keys: [number, v10400.AccountId32][]): Promise<(v10400.StallPrevoteRecord | undefined)[]>
    getKeys(block: Block): Promise<[number, v10400.AccountId32][]>
    getKeys(block: Block, key1: number): Promise<[number, v10400.AccountId32][]>
    getKeys(block: Block, key1: number, key2: v10400.AccountId32): Promise<[number, v10400.AccountId32][]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<[number, v10400.AccountId32][]>
    getKeysPaged(pageSize: number, block: Block, key1: number): AsyncIterable<[number, v10400.AccountId32][]>
    getKeysPaged(pageSize: number, block: Block, key1: number, key2: v10400.AccountId32): AsyncIterable<[number, v10400.AccountId32][]>
    getPairs(block: Block): Promise<[k: [number, v10400.AccountId32], v: (v10400.StallPrevoteRecord | undefined)][]>
    getPairs(block: Block, key1: number): Promise<[k: [number, v10400.AccountId32], v: (v10400.StallPrevoteRecord | undefined)][]>
    getPairs(block: Block, key1: number, key2: v10400.AccountId32): Promise<[k: [number, v10400.AccountId32], v: (v10400.StallPrevoteRecord | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: [number, v10400.AccountId32], v: (v10400.StallPrevoteRecord | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key1: number): AsyncIterable<[k: [number, v10400.AccountId32], v: (v10400.StallPrevoteRecord | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key1: number, key2: v10400.AccountId32): AsyncIterable<[k: [number, v10400.AccountId32], v: (v10400.StallPrevoteRecord | undefined)][]>
}

export const unsettledForcedSet =  {
    /**
     *  Active post-forced-change `SetId` settlement window awaiting quorum commit confirmation.
     */
    v10400: new StorageType('Validator.UnsettledForcedSet', 'Optional', [], v10400.ForcedSetWindow) as UnsettledForcedSetV10400,
}

/**
 *  Active post-forced-change `SetId` settlement window awaiting quorum commit confirmation.
 */
export interface UnsettledForcedSetV10400  {
    is(block: RuntimeCtx): boolean
    get(block: Block): Promise<(v10400.ForcedSetWindow | undefined)>
}

export const supersededGrandpaSets =  {
    /**
     *  Archived standard GRANDPA authority sets superseded by an open [`UnsettledForcedSet`] window,
     *  indexed densely across `0..win.superseded_count`.
     */
    v10400: new StorageType('Validator.SupersededGrandpaSets', 'Optional', [sts.number()], v10400.SupersededStandardSet) as SupersededGrandpaSetsV10400,
}

/**
 *  Archived standard GRANDPA authority sets superseded by an open [`UnsettledForcedSet`] window,
 *  indexed densely across `0..win.superseded_count`.
 */
export interface SupersededGrandpaSetsV10400  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key: number): Promise<(v10400.SupersededStandardSet | undefined)>
    getMany(block: Block, keys: number[]): Promise<(v10400.SupersededStandardSet | undefined)[]>
    getKeys(block: Block): Promise<number[]>
    getKeys(block: Block, key: number): Promise<number[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<number[]>
    getKeysPaged(pageSize: number, block: Block, key: number): AsyncIterable<number[]>
    getPairs(block: Block): Promise<[k: number, v: (v10400.SupersededStandardSet | undefined)][]>
    getPairs(block: Block, key: number): Promise<[k: number, v: (v10400.SupersededStandardSet | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: number, v: (v10400.SupersededStandardSet | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: number): AsyncIterable<[k: number, v: (v10400.SupersededStandardSet | undefined)][]>
}

export const activeSetEnactedBlock =  {
    /**
     *  Block height at which the latest scheduled GRANDPA authority set enacts.
     */
    v10400: new StorageType('Validator.ActiveSetEnactedBlock', 'Default', [], sts.number()) as ActiveSetEnactedBlockV10400,
}

/**
 *  Block height at which the latest scheduled GRANDPA authority set enacts.
 */
export interface ActiveSetEnactedBlockV10400  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): number
    get(block: Block): Promise<(number | undefined)>
}
