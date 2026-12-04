import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {pageMeta} from '../../../.storybook/page'
import ChartsPage from './page'
import {buildDays, overviewStory} from './page.stories.helpers'

export default {title: 'Pages/Charts/Tabs', ...pageMeta(ChartsPage)}

const SAMPLE = buildDays(4, back => ({blocks: 8_500 + back * 10}))

const tabStates = (root: HTMLElement) =>
    within(within(root).getByRole('navigation', {name: 'Chart groups'}))
        .getAllByRole('link')
        .map(a => [a.getAttribute('href'), a.querySelector('[data-slot=badge]')!.textContent, a.getAttribute('aria-current')])

export const EveryTab: StoryObj = overviewStory(SAMPLE, {}, async ({canvasElement}) => {
    expect(tabStates(canvasElement)).toEqual([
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

export const GroupSelected: StoryObj = overviewStory(SAMPLE, {tab: 'network'}, async ({canvasElement}) => {
    expect(tabStates(canvasElement)).toEqual([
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

export const UnknownTabFallsBack: StoryObj = overviewStory(SAMPLE, {tab: 'unknown'}, async ({canvasElement}) => {
    const active = within(within(canvasElement).getByRole('navigation', {name: 'Chart groups'})).getAllByRole('link', {current: 'page'})
    expect(active.map(a => a.getAttribute('href'))).toEqual(['/charts'])
})
