import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {cardsFit, expectArrowsOnLabelLine, expectFits, linkStrip} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import ChartsPage from './page'
import {buildDays, overviewStory} from './page.stories.helpers'

export default {title: 'Pages/Charts/Tabs', ...pageMeta(ChartsPage)}

const SAMPLE = buildDays(4, back => ({blocks: 8_500 + back * 10}))

const tabStates = (root: HTMLElement) =>
    within(within(root).getByRole('navigation', {name: 'Chart groups'}))
        .getAllByRole('link')
        .map(a => [a.getAttribute('href'), a.querySelector('[data-slot=badge]')!.textContent, a.getAttribute('aria-current')])

async function checkStrip(context: Parameters<NonNullable<StoryObj['play']>>[0], current: string) {
    const {canvasElement} = context
    await linkStrip('Chart groups', current)(context)
    expectFits(canvasElement)
    await cardsFit(context)
    const nav = within(canvasElement).getByRole('navigation', {name: 'Chart groups'})
    if (canvasElement.clientWidth < 640) expectArrowsOnLabelLine(nav)
}

export const EveryTab: StoryObj = overviewStory(SAMPLE, {}, async context => {
    await checkStrip(context, 'All')
    expect(tabStates(context.canvasElement)).toEqual([
        ['/charts', '33', 'page'],
        ['/charts?tab=network', '10', null],
        ['/charts?tab=transactions', '6', null],
        ['/charts?tab=contracts', '2', null],
        ['/charts?tab=transfers', '4', null],
        ['/charts?tab=accounts', '3', null],
        ['/charts?tab=governance', '1', null],
        ['/charts?tab=supply', '7', null],
    ])
})

export const GroupSelected: StoryObj = overviewStory(SAMPLE, {tab: 'network'}, async context => {
    await checkStrip(context, 'Network')
    expect(tabStates(context.canvasElement)).toEqual([
        ['/charts', '33', null],
        ['/charts?tab=network', '10', 'page'],
        ['/charts?tab=transactions', '6', null],
        ['/charts?tab=contracts', '2', null],
        ['/charts?tab=transfers', '4', null],
        ['/charts?tab=accounts', '3', null],
        ['/charts?tab=governance', '1', null],
        ['/charts?tab=supply', '7', null],
    ])
})

export const UnknownTabFallsBack: StoryObj = overviewStory(SAMPLE, {tab: 'unknown'}, async context => {
    await checkStrip(context, 'All')
    const active = within(within(context.canvasElement).getByRole('navigation', {name: 'Chart groups'})).getAllByRole('link', {current: 'page'})
    expect(active.map(a => a.getAttribute('href'))).toEqual(['/charts'])
})
