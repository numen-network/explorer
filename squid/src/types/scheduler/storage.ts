import {sts, Block, Bytes, Option, Result, StorageType, RuntimeCtx} from '../support'
import * as v100 from '../v100'
import * as v10200 from '../v10200'

export const agenda =  {
    /**
     *  Items to be executed, indexed by the block number that they should be executed on.
     */
    v100: new StorageType('Scheduler.Agenda', 'Default', [sts.number()], sts.array(() => sts.option(() => v100.Scheduled))) as AgendaV100,
    /**
     *  Items to be executed, indexed by the block number that they should be executed on.
     */
    v10200: new StorageType('Scheduler.Agenda', 'Default', [sts.number()], sts.array(() => sts.option(() => v10200.Scheduled))) as AgendaV10200,
}

/**
 *  Items to be executed, indexed by the block number that they should be executed on.
 */
export interface AgendaV100  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): (v100.Scheduled | undefined)[]
    get(block: Block, key: number): Promise<((v100.Scheduled | undefined)[] | undefined)>
    getMany(block: Block, keys: number[]): Promise<((v100.Scheduled | undefined)[] | undefined)[]>
    getKeys(block: Block): Promise<number[]>
    getKeys(block: Block, key: number): Promise<number[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<number[]>
    getKeysPaged(pageSize: number, block: Block, key: number): AsyncIterable<number[]>
    getPairs(block: Block): Promise<[k: number, v: ((v100.Scheduled | undefined)[] | undefined)][]>
    getPairs(block: Block, key: number): Promise<[k: number, v: ((v100.Scheduled | undefined)[] | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: number, v: ((v100.Scheduled | undefined)[] | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: number): AsyncIterable<[k: number, v: ((v100.Scheduled | undefined)[] | undefined)][]>
}

/**
 *  Items to be executed, indexed by the block number that they should be executed on.
 */
export interface AgendaV10200  {
    is(block: RuntimeCtx): boolean
    getDefault(block: Block): (v10200.Scheduled | undefined)[]
    get(block: Block, key: number): Promise<((v10200.Scheduled | undefined)[] | undefined)>
    getMany(block: Block, keys: number[]): Promise<((v10200.Scheduled | undefined)[] | undefined)[]>
    getKeys(block: Block): Promise<number[]>
    getKeys(block: Block, key: number): Promise<number[]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<number[]>
    getKeysPaged(pageSize: number, block: Block, key: number): AsyncIterable<number[]>
    getPairs(block: Block): Promise<[k: number, v: ((v10200.Scheduled | undefined)[] | undefined)][]>
    getPairs(block: Block, key: number): Promise<[k: number, v: ((v10200.Scheduled | undefined)[] | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: number, v: ((v10200.Scheduled | undefined)[] | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: number): AsyncIterable<[k: number, v: ((v10200.Scheduled | undefined)[] | undefined)][]>
}

export const retries =  {
    /**
     *  Retry configurations for items to be executed, indexed by task address.
     */
    v100: new StorageType('Scheduler.Retries', 'Optional', [sts.tuple(() => [sts.number(), sts.number()])], v100.RetryConfig) as RetriesV100,
}

/**
 *  Retry configurations for items to be executed, indexed by task address.
 */
export interface RetriesV100  {
    is(block: RuntimeCtx): boolean
    get(block: Block, key: [number, number]): Promise<(v100.RetryConfig | undefined)>
    getMany(block: Block, keys: [number, number][]): Promise<(v100.RetryConfig | undefined)[]>
    getKeys(block: Block): Promise<[number, number][]>
    getKeys(block: Block, key: [number, number]): Promise<[number, number][]>
    getKeysPaged(pageSize: number, block: Block): AsyncIterable<[number, number][]>
    getKeysPaged(pageSize: number, block: Block, key: [number, number]): AsyncIterable<[number, number][]>
    getPairs(block: Block): Promise<[k: [number, number], v: (v100.RetryConfig | undefined)][]>
    getPairs(block: Block, key: [number, number]): Promise<[k: [number, number], v: (v100.RetryConfig | undefined)][]>
    getPairsPaged(pageSize: number, block: Block): AsyncIterable<[k: [number, number], v: (v100.RetryConfig | undefined)][]>
    getPairsPaged(pageSize: number, block: Block, key: [number, number]): AsyncIterable<[k: [number, number], v: (v100.RetryConfig | undefined)][]>
}
