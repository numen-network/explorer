import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, spyOn, userEvent, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, hashOf, HEAD, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit, tileText} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import SchedulerPage from './page'
import {lookupId, scheduledTask, schedulerStory} from './page.stories.helpers'

export default {title: 'Pages/Scheduler/Scheduled', ...pageMeta(SchedulerPage)}

const ANON_SHORT = shortAddr(ss58Encode(PEOPLE[2].id, chainInfo.ss58))
const NUDGE_CALL = {__kind: 'Referenda', value: {__kind: 'nudge_referendum', index: 5}}
const SPEND_CALL = (amount: number, who: string) => ({__kind: 'Treasury', value: {__kind: 'spend', amount: numn(amount), beneficiary: who, validFrom: null}})
const SPEND_LOCAL_CALL = (amount: number, who: {id: string}) => ({__kind: 'Treasury', value: {__kind: 'spend_local', amount: numn(amount), beneficiary: lookupId(who)}})
const REMARK_CALL = {__kind: 'System', value: {__kind: 'remark', remark: '0x6e756d656e'}}

const BATCH_SPEND_CALL = {
    __kind: 'Utility',
    value: {
        __kind: 'batch_all',
        calls: [SPEND_CALL(75_000, PEOPLE[0].id), SPEND_LOCAL_CALL(50_000, PEOPLE[1])],
    },
}

const BATCH_REMARK_CALL = {
    __kind: 'Utility',
    value: {
        __kind: 'batch_all',
        calls: [REMARK_CALL, REMARK_CALL],
    },
}

const UNNOTED_HASH = hashOf('unnoted', 1)

const EVERY_CASE = [
    scheduledTask({
        n: 0,
        when: HEAD + 600,
        origin: {__kind: 'Origins', value: {__kind: 'MediumSpender'}},
        call: BATCH_SPEND_CALL,
        referendum: {index: 6, title: 'Confirming with approval and support both above their curves'},
    }),
    scheduledTask({
        n: 1,
        when: HEAD + 4_320,
        origin: {__kind: 'system', value: {__kind: 'Signed', value: PEOPLE[2].id}},
        call: REMARK_CALL,
        period: 4_320,
        repetitions: 3,
    }),
    scheduledTask({
        n: 2,
        when: HEAD + 86_400,
        call: NUDGE_CALL,
    }),
    scheduledTask({
        n: 3,
        when: HEAD + 172_800,
        origin: {__kind: 'Origins', value: {__kind: 'SmallSpender'}},
        callHash: UNNOTED_HASH,
        referendum: {index: 8, title: null},
    }),
    scheduledTask({
        n: 4,
        when: HEAD + 259_200,
        origin: {__kind: 'Origins', value: {__kind: 'SmallSpender'}},
        call: SPEND_CALL(12_345, PEOPLE[0].id),
    }),
]

const MANY_TASKS = Array.from({length: 25}, (_, i) => scheduledTask({n: i, when: HEAD + (i + 1) * 60, call: NUDGE_CALL}))

export const Empty: StoryObj = {
    ...schedulerStory({scheduled: [], executed: [scheduledTask({n: 9, status: 'Dispatched', call: NUDGE_CALL})]}),
    play: all(cardsFit, async ({canvas}) => {
        expect(canvas.getByText('No scheduled tasks yet.')).toBeInTheDocument()
        expect(canvas.queryByText('Scheduled Treasury Spends')).not.toBeInTheDocument()
    }),
}

export const One: StoryObj = {
    ...schedulerStory({scheduled: [scheduledTask({n: 0, when: HEAD + 360, call: NUDGE_CALL})]}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvas.queryByText('Scheduled Treasury Spends')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'When')).toEqual(['in 1h · #1,000,360'])
        expect(columnTexts(canvasElement, 'Call')).toEqual(['Referenda.nudge_referendum'])
    }),
}

export const DueBoundary: StoryObj = {
    ...schedulerStory({
        scheduled: [
            scheduledTask({n: 0, when: HEAD - 1, call: BATCH_REMARK_CALL}),
            scheduledTask({n: 1, when: HEAD, call: NUDGE_CALL}),
            scheduledTask({n: 2, when: HEAD + 1, call: REMARK_CALL}),
        ],
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.queryByText('Scheduled Treasury Spends')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'When')).toEqual(['Due#999,999', 'Due#1,000,000', 'in 10s · #1,000,001'])
        expect(canvas.getByRole('link', {name: '#999,999'})).toHaveAttribute('href', '/block/999999')
        expect(canvas.getByRole('link', {name: '#1,000,000'})).toHaveAttribute('href', '/block/1000000')
        expect(canvas.queryByRole('link', {name: '#1,000,001'})).not.toBeInTheDocument()
    }),
}

export const EveryCase: StoryObj = {
    ...schedulerStory({scheduled: EVERY_CASE}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(tileText(canvasElement, 'Scheduled Treasury Spends')).toEqual(['Scheduled Treasury Spends', '3', 'Amount', '≈137.34K NUMN'])
        expect(columnTexts(canvasElement, 'Call')).toEqual([
            'Utility.batch_allin Referendum #6Treasury.spend · Treasury.spend_local',
            'System.remark',
            'Referenda.nudge_referendum',
            `${shortHash(UNNOTED_HASH)}in Referendum #8`,
            'Treasury.spend',
        ])
        expect(columnTexts(canvasElement, 'Interval')).toEqual(['—', '12h', '—', '—', '—'])
        expect(columnTexts(canvasElement, 'Origin')).toEqual(['MediumSpender', ANON_SHORT, 'Root', 'SmallSpender', 'SmallSpender'])
        const refLink = canvas.getByRole('link', {name: 'Referendum #6'})
        expect(refLink).toHaveAttribute('href', '/referendum/6')
        expect(canvas.getByRole('link', {name: 'Referendum #8'})).toHaveAttribute('href', '/referendum/8')
        expect(canvas.getByText(shortHash(UNNOTED_HASH))).toBeInTheDocument()
        const toggles = canvas.getAllByRole('button', {name: 'expand'})
        expect(toggles).toHaveLength(4)

        refLink.addEventListener('click', e => e.preventDefault(), {once: true})
        await userEvent.click(refLink)
        expect(toggles[0]).toHaveAttribute('aria-expanded', 'false')

        const blockLink = within(canvasElement.querySelectorAll('tbody tr')[0] as HTMLElement).getByRole('link', {name: /^#/})
        blockLink.addEventListener('click', e => e.preventDefault(), {once: true})
        await userEvent.click(blockLink)
        expect(toggles[0]).toHaveAttribute('aria-expanded', 'false')
    }),
}

export const IntervalTooltip: StoryObj = {
    ...schedulerStory({scheduled: [EVERY_CASE[1]]}),
    play: async ({canvas}) => {
        await userEvent.hover(canvas.getByText('12h'))
        expect(await screen.findByText('Period 4,320 blocks · Remaining 3')).toBeInTheDocument()
    },
}

export const CopyUnnotedHash: StoryObj = {
    ...schedulerStory({scheduled: [EVERY_CASE[3]]}),
    play: async ({canvas}) => {
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        await userEvent.click(canvas.getByRole('button', {name: 'copy'}))
        expect(write).toHaveBeenCalledWith(UNNOTED_HASH)
        write.mockRestore()
    },
}

export const ExpandedCallTree: StoryObj = {
    ...schedulerStory({scheduled: [EVERY_CASE[0]]}),
    play: async ({canvas, canvasElement}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
        expect(canvas.getAllByText('Utility.batch_all')).toHaveLength(2)
        expect(canvas.getByText('Treasury.spend')).toBeVisible()
        expect(canvas.getByText('Treasury.spend_local')).toBeVisible()
        await userEvent.click(canvas.getAllByRole('tab', {name: 'JSON'})[0])
        expect(canvasElement.querySelector('pre')).toHaveTextContent('"__kind": "Treasury"')
        await userEvent.click(canvas.getAllByRole('tab', {name: 'Table'})[0])
        expect(canvas.getByText('2 calls')).toBeVisible()
    },
}

export const Many: StoryObj = {
    ...schedulerStory({scheduled: MANY_TASKS}),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(within(canvasElement).getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/scheduler?page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...schedulerStory({scheduled: MANY_TASKS, searchParams: {page: lastPage(MANY_TASKS.length)}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^2$/)
        await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    }),
}

const MAX_U128 = '340282366920938463463374607431768211455'
const EXTREME_SPEND_CALL = {__kind: 'Treasury', value: {__kind: 'spend', amount: MAX_U128, beneficiary: PEOPLE[0].id, validFrom: null}}

export const ExtremeAndPeriodicEdges: StoryObj = {
    ...schedulerStory({
        scheduled: [
            scheduledTask({
                n: 0,
                when: HEAD + 60,
                origin: {__kind: 'system', value: {__kind: 'Signed', value: PEOPLE[7].id}},
                call: EXTREME_SPEND_CALL,
                period: 1,
                repetitions: null,
            }),
            scheduledTask({
                n: 1,
                when: HEAD + 120,
                origin: {__kind: 'system', value: {__kind: 'Signed', value: PEOPLE[0].id}},
                call: REMARK_CALL,
                period: 6,
                repetitions: null,
            }),
        ],
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(tileText(canvasElement, 'Scheduled Treasury Spends')).toEqual(['Scheduled Treasury Spends', '1', 'Amount', '≈340.28E NUMN'])
        expect(columnTexts(canvasElement, 'Origin')).toEqual(['Longest display a chain can hold', 'Polaris Guild'])
        expect(columnTexts(canvasElement, 'Interval')).toEqual(['10s', '1m'])
        await userEvent.hover(canvas.getByText('10s'))
        expect(await screen.findByText('Period 1 block')).toBeInTheDocument()
        await userEvent.unhover(canvas.getByText('10s'))
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...schedulerStory({scheduled: MANY_TASKS, searchParams: {page: '99'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No scheduled tasks yet.')).toBeInTheDocument()
        expectPagersFit(canvasElement)
    }),
}
