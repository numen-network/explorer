import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, screen, userEvent, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, hashOf, HEAD, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit, filterOptions} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import SchedulerPage from './page'
import {lookupId, moduleError, scheduledTask, schedulerStory} from './page.stories.helpers'

export default {title: 'Pages/Scheduler/Executed', ...pageMeta(SchedulerPage)}

const ANON_SHORT = shortAddr(ss58Encode(PEOPLE[2].id, chainInfo.ss58))
const WASM_SAMPLE = '0x0061736d01000000' + 'ab'.repeat(24)
const UPGRADE_CALL = {__kind: 'Prime', value: {__kind: 'upgrade', code: WASM_SAMPLE}}
const SPEND_LOCAL_CALL = {__kind: 'Treasury', value: {__kind: 'spend_local', amount: numn(9_000_000), beneficiary: lookupId(PEOPLE[0])}}
const REMARK_CALL = {__kind: 'System', value: {__kind: 'remark', remark: '0x6e756d656e'}}
const MISSING_HASH = hashOf('missing', 1)

const EVERY_RESULT = [
    scheduledTask({
        n: 0,
        status: 'Dispatched',
        origin: {__kind: 'Origins', value: {__kind: 'RuntimeUpgrade'}},
        call: UPGRADE_CALL,
        referendum: {index: 10, title: 'Approved early after eight days waiting for its decision deposit'},
        endedBlock: HEAD - 60,
        result: {__kind: 'Ok'},
    }),
    scheduledTask({
        n: 1,
        status: 'Dispatched',
        origin: {__kind: 'Origins', value: {__kind: 'BigSpender'}},
        call: SPEND_LOCAL_CALL,
        referendum: {index: 4, title: null},
        endedBlock: HEAD - 300,
        result: {__kind: 'Err', value: moduleError('Treasury', 'InsufficientPermission')},
    }),
    scheduledTask({
        n: 2,
        status: 'CallUnavailable',
        origin: {__kind: 'Origins', value: {__kind: 'SmallSpender'}},
        callHash: MISSING_HASH,
        endedBlock: HEAD - 900,
    }),
    scheduledTask({
        n: 3,
        status: 'PermanentlyOverweight',
        origin: {__kind: 'system', value: {__kind: 'Signed', value: PEOPLE[2].id}},
        call: REMARK_CALL,
        period: 360,
        repetitions: 5,
        endedBlock: HEAD - 1_800,
    }),
    scheduledTask({
        n: 4,
        status: 'Dispatched',
        origin: {__kind: 'system', value: {__kind: 'Signed', value: PEOPLE[0].id}},
        call: REMARK_CALL,
        endedBlock: HEAD - 2_100,
        result: {__kind: 'Err', value: {__kind: 'BadOrigin'}},
    }),
    scheduledTask({
        n: 5,
        status: 'Dispatched',
        origin: null,
        callHash: null,
        endedBlock: HEAD - 2_400,
        result: {__kind: 'Err', value: null},
    }),
]

const EXTRA_PRIME_SUCCESS = Array.from({length: 20}, (_, i) =>
    scheduledTask({n: 40 + i, status: 'Dispatched', call: UPGRADE_CALL, endedBlock: HEAD - 4_000 - i * 10, result: {__kind: 'Ok'}})
)

const MANY_EXECUTED = Array.from({length: 25}, (_, i) =>
    scheduledTask({n: i, status: 'Dispatched', call: REMARK_CALL, endedBlock: HEAD - (i + 1) * 20})
)

const executedTab = (rows: ReturnType<typeof scheduledTask>[], filters: Record<string, string> = {}) =>
    schedulerStory({executed: rows, searchParams: {tab: 'executed', ...filters}})

export const Empty: StoryObj = {
    ...executedTab([]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No executed tasks yet.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Result')).toBeNull()
        expect(await filterOptions(canvasElement, 'Pallet')).toBeNull()
    }),
}

export const One: StoryObj = {
    ...executedTab([EVERY_RESULT[0]]),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Success'])
    }),
}

export const EveryResult: StoryObj = {
    ...executedTab(EVERY_RESULT),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Result')).toEqual([
            'Success',
            'Failed · Treasury.InsufficientPermission',
            'Call unavailable',
            'Permanently overweight',
            'Failed · BadOrigin',
            'Failed',
        ])
        expect(columnTexts(canvasElement, 'Origin')).toEqual(['RuntimeUpgrade', 'BigSpender', 'SmallSpender', ANON_SHORT, 'Polaris Guild', '—'])
        expect(columnTexts(canvasElement, 'Interval')).toEqual(['—', '—', '—', '1h', '—', '—'])
        expect(columnTexts(canvasElement, 'Call')[5]).toBe('—')
        expect(canvas.getByText(shortHash(MISSING_HASH))).toBeInTheDocument()
        expect(canvas.getAllByRole('button', {name: 'expand'})).toHaveLength(4)
        expect(await filterOptions(canvasElement, 'Result')).toEqual([
            '[All 6]',
            'Success 1',
            'Failed 3',
            'Call unavailable 1',
            'Permanently overweight 1',
        ])
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['[All 6]', 'Prime 1', 'System 2', 'Treasury 1'])
    }),
}

export const OnlyUnavailable: StoryObj = {
    ...executedTab([EVERY_RESULT[2]]),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Call unavailable'])
        expect(await filterOptions(canvasElement, 'Result')).toEqual([
            '[All 1]',
            'Success 0',
            'Failed 0',
            'Call unavailable 1',
            'Permanently overweight 0',
        ])
        expect(await filterOptions(canvasElement, 'Pallet')).toBeNull()
    }),
}

export const FilteredByResult: StoryObj = {
    ...executedTab(
        [...EVERY_RESULT, ...Array.from({length: 20}, (_, i) => scheduledTask({n: 10 + i, status: 'Dispatched', call: REMARK_CALL, endedBlock: HEAD - 3_000 - i * 10}))],
        {status: 'Success', page: '2'}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const resultSelect = within(canvasElement).getByRole('combobox', {name: 'Result'})
        expect(resultSelect).toHaveTextContent('Success')
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Success'])
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['[All 21]', 'Prime 1', 'System 20', 'Treasury 0'])
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {name: /page 1$/})).toHaveAttribute('href', '/scheduler?tab=executed&status=Success&page=1&size=20')

        await userEvent.click(resultSelect)
        await userEvent.click(await screen.findByRole('option', {name: /^Failed\b/}))
        expect(getRouter().push).toHaveBeenCalledWith('/scheduler?tab=executed&status=Failed', {scroll: false})
    }),
}

export const FilteredByPallet: StoryObj = {
    ...executedTab([...EXTRA_PRIME_SUCCESS, ...EVERY_RESULT], {status: 'Success', pallet: 'Prime', page: '2'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(within(canvasElement).getByRole('combobox', {name: 'Result'})).toHaveTextContent('Success')
        const palletSelect = within(canvasElement).getByRole('combobox', {name: 'Pallet'})
        expect(palletSelect).toHaveTextContent('Prime')
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Success'])
        expect(await filterOptions(canvasElement, 'Result')).toEqual([
            'All 21',
            '[Success 21]',
            'Failed 0',
            'Call unavailable 0',
            'Permanently overweight 0',
        ])
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {name: /page 1$/})).toHaveAttribute('href', '/scheduler?tab=executed&status=Success&pallet=Prime&page=1&size=20')

        const expandBtn = canvas.getByRole('button', {name: 'expand'})
        expect(expandBtn).toHaveAttribute('aria-expanded', 'false')
        const blockLink = canvas.getByRole('link', {name: '#999,940'})
        blockLink.addEventListener('click', e => e.preventDefault(), {once: true})
        await userEvent.click(blockLink)
        expect(expandBtn).toHaveAttribute('aria-expanded', 'false')

        const refLink = canvas.getByRole('link', {name: 'Referendum #10'})
        refLink.addEventListener('click', e => e.preventDefault(), {once: true})
        await userEvent.click(refLink)
        expect(expandBtn).toHaveAttribute('aria-expanded', 'false')

        await userEvent.click(palletSelect)
        await userEvent.click(await screen.findByRole('option', {name: /^System\b/}))
        expect(getRouter().push).toHaveBeenCalledWith('/scheduler?tab=executed&status=Success&pallet=System', {scroll: false})
    }),
}

export const NoMatch: StoryObj = {
    ...executedTab(EVERY_RESULT, {status: 'PermanentlyOverweight', pallet: 'Prime'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No matching executed tasks.')).toBeInTheDocument()
        expect(within(canvasElement).getByRole('combobox', {name: 'Result'})).toHaveTextContent('Permanently overweight')
        expect(within(canvasElement).getByRole('combobox', {name: 'Pallet'})).toHaveTextContent('Prime')
        expect(await filterOptions(canvasElement, 'Result')).toEqual([
            'All 1',
            'Success 1',
            'Failed 0',
            'Call unavailable 0',
            '[Permanently overweight 0]',
        ])
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['All 1', '[Prime 0]', 'System 1', 'Treasury 0'])
    },
}

export const ExpandedCall: StoryObj = {
    ...executedTab([EVERY_RESULT[3]]),
    play: async ({canvas, canvasElement}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
        expect(canvas.getAllByText('System.remark')).toHaveLength(2)
        expect(canvas.getByText('remark')).toBeVisible()
        await userEvent.click(canvas.getByRole('tab', {name: 'JSON'}))
        expect(canvasElement.querySelector('pre')).toHaveTextContent('"remark": "0x6e756d656e (5 bytes)"')
        await userEvent.click(canvas.getByRole('tab', {name: 'Table'}))
        expect(canvas.getByText('remark')).toBeVisible()
    },
}

export const Many: StoryObj = {
    ...executedTab(MANY_EXECUTED),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(within(canvasElement).getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/scheduler?tab=executed&page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...executedTab(MANY_EXECUTED, {page: lastPage(MANY_EXECUTED.length)}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^2$/)
        await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    }),
}
