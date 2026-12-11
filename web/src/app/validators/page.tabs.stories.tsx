import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {tabCount} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import ValidatorsPage from './page'
import {running, validator} from './page.stories.helpers'

export default {title: 'Pages/Validators/Tabs', ...pageMeta(ValidatorsPage)}

const TABS_DATA = {
    validators: [validator(1), validator(2)],
    validatorsConnection: {totalCount: 2},
    validatorSteps: [],
    validatorStepsConnection: {totalCount: 12},
    sessions: [running()],
    sessionsConnection: {totalCount: 16_667},
}

const expectTabs = (root: HTMLElement, active: RegExp) => {
    const nav = within(root).getByRole('navigation', {name: 'Validators'})
    const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
    expect(slugs).toEqual(['validators', 'history', 'sessions'])
    expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(active)
    expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['2', '12', '16,667'])
}

// opened without a tab the page lands on Validators, and every tab counts its list
export const EveryTab: StoryObj = {
    ...pageStory(TABS_DATA),
    play: async ({canvasElement}) => expectTabs(canvasElement, /^Validators/),
}

export const HistoryOpen: StoryObj = {
    ...pageStory(TABS_DATA, {searchParams: {tab: 'history'}}),
    play: async ({canvasElement}) => expectTabs(canvasElement, /^History/),
}

export const SessionsOpen: StoryObj = {
    ...pageStory(TABS_DATA, {searchParams: {tab: 'sessions'}}),
    play: async ({canvasElement}) => expectTabs(canvasElement, /^Sessions/),
}

// an unrecognised tab falls back to Validators
export const UnknownTabFallsBack: StoryObj = {
    ...pageStory(TABS_DATA, {searchParams: {tab: 'bogus'}}),
    play: async ({canvasElement}) => expectTabs(canvasElement, /^Validators/),
}
