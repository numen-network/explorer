import type {AccountRef} from '@/lib/gql'

export interface VestingScheduleItem {
    locked: string
    perBlock: string
    start: number
    end: number
    unlocked: string
    unlockable: string
    stillVesting: string
}

export interface VestingListRow {
    id: string
    account: AccountRef
    inLock: string
    total: string
    unlockable: string
    stillVesting: string
    schedules: VestingScheduleItem[]
}
