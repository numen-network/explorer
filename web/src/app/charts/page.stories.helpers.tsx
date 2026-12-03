import type {StoryObj} from '@storybook/nextjs-vite'
import {shiftDay} from '@/lib/charts'
import type {PalletDayRow} from '@/lib/gql'
import {GENESIS_ISSUANCE, HEAD} from '../../../../mock/fixtures.js'
import {DAILY, palletDaysFor} from '../../../../mock/fixtures/home.js'
import {pageStory} from '../../../.storybook/page'
import {dailyMock, palletMock, type Day} from './[slug]/page.stories.helpers'

export const HEAD_DAY = '2026-12-03'
export const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

export function makeDay(id: string, overrides: Partial<Day> = {}): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        ...overrides,
    }
}

// count calendar days ending on HEAD_DAY (back = 0 is in-progress HEAD_DAY), oldest first
export function buildDays(count: number, make: (back: number, id: string) => Partial<Day> | null): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        const id = shiftDay(HEAD_DAY, -back)
        const patch = make(back, id)
        if (patch !== null) out.push(makeDay(id, patch))
    }
    return out
}

export function overviewStory(
    days: Day[],
    searchParams: Record<string, string> = {},
    play?: StoryObj['play'],
    palletRows: PalletDayRow[] = palletDaysFor(days)
): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: '0x' + '0'.repeat(64), issuanceTotal: GENESIS_ISSUANCE}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
                ...palletMock(palletRows),
            },
            {searchParams}
        ),
        play,
    }
}
