import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, screen, userEvent, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, hashOf, HEAD, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit, filterOptions} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import GovernancePage from './page'
import {lookupId, moduleError, scheduledTask, schedulerStory} from './page.stories.helpers'

export default {title: 'Pages/Governance/Executed', ...pageMeta(GovernancePage)}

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
]

const MANY_EXECUTED = Array.from({length: 25}, (_, i) =>
    scheduledTask({n: i, status: 'Dispatched', call: REMARK_CALL, endedBlock: HEAD - (i + 1) * 20})
)

const executedTab = (rows: ReturnType<typeof scheduledTask>[], filters: Record<string, string> = {}) =>
    schedulerStory({executed: rows, searchParams: {tab: 'scheduler-executed', ...filters}})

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
        ])
        expect(columnTexts(canvasElement, 'Origin')).toEqual(['RuntimeUpgrade', 'BigSpender', 'SmallSpender', ANON_SHORT])
        expect(columnTexts(canvasElement, 'Interval')).toEqual(['—', '—', '—', '1h'])
        expect(canvas.getByText(shortHash(MISSING_HASH))).toBeInTheDocument()
        expect(canvas.getAllByRole('button', {name: 'expand'})).toHaveLength(3)
    }),
}

export const FilterOptions: StoryObj = {
    ...executedTab(EVERY_RESULT),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Result')).toEqual([
            '[All 4]',
            'Success 1',
            'Failed 1',
            'Call unavailable 1',
            'Permanently overweight 1',
        ])
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['[All 4]', 'Prime 1', 'System 1', 'Treasury 1'])
    },
}

export const FilteredByResult: StoryObj = {
    ...executedTab(
        [...EVERY_RESULT, ...Array.from({length: 20}, (_, i) => scheduledTask({n: 10 + i, status: 'Dispatched', call: REMARK_CALL, endedBlock: HEAD - 3_000 - i * 10}))],
        {status: 'Success', page: '2'}
    ),
    play: async ({canvasElement}) => {
        const resultSelect = within(canvasElement).getByRole('combobox', {name: 'Result'})
        expect(resultSelect).toHaveTextContent('Success')
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Success'])
        await userEvent.click(resultSelect)
        await userEvent.click(await screen.findByRole('option', {name: /^Failed\b/}))
        expect(getRouter().push).toHaveBeenCalledWith('/governance?tab=scheduler-executed&status=Failed', {scroll: false})
    },
}

export const ResultKeepsZeroCountPallets: StoryObj = {
    ...executedTab(EVERY_RESULT, {status: 'Failed'}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Failed · Treasury.InsufficientPermission'])
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['[All 4]', 'Prime 0', 'System 0', 'Treasury 1'])
    },
}

export const FilteredByPallet: StoryObj = {
    ...executedTab(EVERY_RESULT, {pallet: 'Prime'}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('combobox', {name: 'Pallet'})).toHaveTextContent('Prime')
        expect(columnTexts(canvasElement, 'Result')).toEqual(['Success'])
        expect(await filterOptions(canvasElement, 'Result')).toEqual([
            '[All 4]',
            'Success 1',
            'Failed 0',
            'Call unavailable 0',
            'Permanently overweight 0',
        ])
    },
}

export const NoMatch: StoryObj = {
    ...executedTab(EVERY_RESULT, {status: 'PermanentlyOverweight', pallet: 'Prime'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No matching executed tasks.')).toBeInTheDocument()
        expect(within(canvasElement).getByRole('combobox', {name: 'Result'})).toHaveTextContent('Permanently overweight')
        expect(within(canvasElement).getByRole('combobox', {name: 'Pallet'})).toHaveTextContent('Prime')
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
        expect(within(canvasElement).getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/governance?tab=scheduler-executed&page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...executedTab(MANY_EXECUTED, {page: lastPage(MANY_EXECUTED.length)}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
    }),
}
