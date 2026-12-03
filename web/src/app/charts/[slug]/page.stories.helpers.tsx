import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug} from '@/lib/charts'
import type {ActiveAccountPeriodRow, LockDayRow, PalletDayRow} from '@/lib/gql'
import {DAILY, activeAccountPeriodsFor, lockDaysFor, palletDaysFor} from '../../../../../mock/fixtures/home.js'
import {axesLegible, expectFits, expectLegibleAxes, lonePointsPainted} from '../../../../.storybook/fit'
import {pageStory} from '../../../../.storybook/page'

export type Day = (typeof DAILY)[number]
export type Play = NonNullable<StoryObj['play']>

// a line through a single day has no segment to draw, so the day shows as a dot
const oneDayLine: StoryObj['play'] = async context => {
    await waitFor(() => expectLegibleAxes(context.canvasElement))
    await lonePointsPainted(context)
}

type DailyArgs = {where?: {date_gte?: string; date_lte?: string; date_lt?: string}; orderBy?: string | string[]; limit?: number; offset?: number}

function filterDays(days: Day[], where?: DailyArgs['where']) {
    if (!where) return days
    return days.filter(
        d => (!where.date_gte || d.date >= where.date_gte) && (!where.date_lte || d.date <= where.date_lte) && (!where.date_lt || d.date < where.date_lt)
    )
}

export function dailyMock(days: Day[], applyWhere = true) {
    return {
        dailyStats: ({where, orderBy, limit, offset = 0}: DailyArgs = {}) => {
            let list = applyWhere ? filterDays(days, where) : [...days]
            const order = Array.isArray(orderBy) ? orderBy[0] : orderBy
            if (order === 'date_DESC') list = [...list].reverse()
            return limit != null ? list.slice(offset, offset + limit) : list.slice(offset)
        },
        dailyStatsConnection: ({where}: DailyArgs = {}) => ({
            totalCount: (applyWhere ? filterDays(days, where) : days).length,
        }),
    }
}

type PalletArgs = {where?: {day_gte?: string; day_lte?: string; pallet_not_eq?: string}}

export function palletMock(rows: PalletDayRow[]) {
    return {
        palletDayStats: ({where}: PalletArgs = {}) => {
            if (!where) return rows
            return rows.filter(
                r =>
                    (!where.pallet_not_eq || r.pallet !== where.pallet_not_eq) &&
                    (!where.day_gte || r.day >= where.day_gte) &&
                    (!where.day_lte || r.day <= where.day_lte)
            )
        },
    }
}

type ActivePeriodArgs = {where?: {granularity_eq?: string; period_gte?: string; period_lte?: string}}

export function activeAccountPeriodsMock(rows: (ActiveAccountPeriodRow & {granularity?: string})[]) {
    return {
        activeAccountPeriods: ({where}: ActivePeriodArgs = {}) => {
            if (!where) return rows
            return rows.filter(
                r =>
                    (!where.granularity_eq || !r.granularity || r.granularity === where.granularity_eq) &&
                    (!where.period_gte || r.period >= where.period_gte) &&
                    (!where.period_lte || r.period <= where.period_lte)
            )
        },
    }
}

type LockArgs = {where?: {day_gte?: string; day_lte?: string}}

export function lockMock(rows: LockDayRow[]) {
    return {
        lockDayStats: ({where}: LockArgs = {}) => {
            if (!where) return rows
            return rows.filter(r => (!where.day_gte || r.day >= where.day_gte) && (!where.day_lte || r.day <= where.day_lte))
        },
    }
}

export const chart = (slug: string, days: Day[], searchParams = {}): StoryObj => ({
    ...pageStory(
        {
            ...dailyMock(days),
            ...(slug === 'calls-by-pallet' ? palletMock(palletDaysFor(days)) : {}),
            ...(slug === 'active-accounts' ? activeAccountPeriodsMock(activeAccountPeriodsFor(days)) : {}),
            ...(slug === 'supply-composition' ? lockMock(lockDaysFor(days)) : {}),
        },
        {params: {slug}, searchParams}
    ),
    play: days.length ? (days.length === 1 && chartBySlug(slug)!.kind === 'line' ? oneDayLine : axesLegible) : undefined,
})

export const NONE: Day[] = []
export const FIRST = DAILY.slice(0, 1)

export const checked = (story: StoryObj, check: Play): StoryObj => ({
    ...story,
    play: async context => {
        await story.play?.(context)
        await check(context)
    },
})

// reads the visible KPI tiles (or mobile StatList rows) as [label, value, change] triples
export function kpiRows(root: HTMLElement): [label: string, value: string, change: string][] {
    const box = root.querySelector<HTMLElement>('[data-slot=chart-kpis]')
    if (!box) return []
    const items = [...box.querySelectorAll<HTMLElement>('[data-slot=stat-row], [data-slot=card-header]')].filter(el => el.checkVisibility())
    return items.map(el => {
        if (el.matches('[data-slot=stat-row]')) {
            return [
                el.children[0].textContent!,
                el.querySelector('[data-slot=stat-value]')!.textContent!,
                el.querySelector('[data-slot=stat-foot]')!.textContent!,
            ]
        }
        const card = el.closest('[data-slot=card]')!
        return [
            card.querySelector('[data-slot=card-description]')!.textContent!,
            card.querySelector('[data-slot=card-title]')!.textContent!,
            card.querySelector('[data-slot=card-content]')!.textContent!,
        ]
    })
}

export function expectKpisFit(root: HTMLElement) {
    const box = root.querySelector<HTMLElement>('[data-slot=chart-kpis]')!
    const visible = [...box.querySelectorAll<HTMLElement>('[data-slot=card]')].filter(el => el.checkVisibility())
    expectFits(...visible)
    const folded = box.querySelector('[data-slot=stat-row]')!.checkVisibility()
    expect(folded).toBe(box.clientWidth < 480)
}
