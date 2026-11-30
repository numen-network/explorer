import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, spyOn, userEvent, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, hashOf, HEAD, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit, tileText} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import GovernancePage from './page'
import {lookupId, scheduledTask, schedulerStory} from './page.stories.helpers'

export default {title: 'Pages/Governance/Scheduler', ...pageMeta(GovernancePage)}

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
            scheduledTask({n: 0, when: HEAD, call: NUDGE_CALL}),
            scheduledTask({n: 1, when: HEAD + 1, call: REMARK_CALL}),
        ],
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(columnTexts(canvasElement, 'When')).toEqual(['Due#1,000,000', 'in 10s · #1,000,001'])
        expect(canvas.getByRole('link', {name: '#1,000,000'})).toHaveAttribute('href', '/block/1000000')
        expect(canvas.queryByRole('link', {name: '#1,000,001'})).not.toBeInTheDocument()
    }),
}

export const EveryCase: StoryObj = {
    ...schedulerStory({scheduled: EVERY_CASE}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(tileText(canvasElement, 'Scheduled Treasury Spends')).toEqual(['Scheduled Treasury Spends', '2', 'Amount', '125K NUMN'])
        expect(columnTexts(canvasElement, 'Interval')).toEqual(['—', '12h', '—', '—'])
        expect(columnTexts(canvasElement, 'Origin')).toEqual(['MediumSpender', ANON_SHORT, 'Root', 'SmallSpender'])
        expect(canvas.getByRole('link', {name: 'Referendum #6'})).toHaveAttribute('href', '/referendum/6')
        expect(canvas.getByRole('link', {name: 'Referendum #8'})).toHaveAttribute('href', '/referendum/8')
        expect(canvas.getByText(shortHash(UNNOTED_HASH))).toBeInTheDocument()
        expect(canvas.getAllByRole('button', {name: 'expand'})).toHaveLength(3)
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
        expect(within(canvasElement).getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/governance?tab=scheduler&page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...schedulerStory({scheduled: MANY_TASKS, searchParams: {tab: 'scheduler', page: lastPage(MANY_TASKS.length)}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
    }),
}
