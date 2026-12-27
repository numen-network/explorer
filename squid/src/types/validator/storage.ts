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
