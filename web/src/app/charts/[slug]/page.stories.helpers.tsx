import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug} from '@/lib/charts'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {axesLegible, expectFits, expectLegibleAxes, lonePointsPainted} from '../../../../.storybook/fit'
import {pageStory} from '../../../../.storybook/page'

export type Day = (typeof DAILY)[number]
export type Play = NonNullable<StoryObj['play']>

// a line through a single day has no segment to draw, so the day shows as a dot
const oneDayLine: StoryObj['play'] = async context => {
    await waitFor(() => expectLegibleAxes(context.canvasElement))
    await lonePointsPainted(context)
}

export const chart = (slug: string, days: Day[], searchParams = {}): StoryObj => ({
    ...pageStory({dailyStats: days}, {params: {slug}, searchParams}),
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
