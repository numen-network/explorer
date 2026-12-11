import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {proposals, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {numn, paged} from '../../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, build, story, voting, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Governance | Proposed', ...pageMeta(AccountPage), decorators: [wellKnown]}

export const One: StoryObj = {
    ...story({account: voting(numn(1_000)), proposed: proposals(1)}, {tab: 'proposed'}),
    play: all(cardsFit, async ({canvasElement}) => expect(columnTexts(canvasElement, 'Referendum')).toEqual(['#1 · Referendum 1 title'])),
}

const manyProposed = proposals(25)

const pagedProposed = (searchParams: Record<string, string> = {}) => {
    const data = build({account: voting(numn(1_000)), proposed: manyProposed})
    const origReferendums = data.referendums as (args: {where?: {deposits_some?: unknown}; limit: number; offset?: number}) => unknown[]
    return pageStory(
        {
            ...data,
            referendums: (args: {where?: {deposits_some?: unknown}; limit: number; offset?: number}) =>
                args.where?.deposits_some ? paged(manyProposed)(args) : origReferendums(args),
        },
        {params: {id: SUBJECT}, searchParams: {tab: 'proposed', ...searchParams}}
    )
}

export const Many: StoryObj = {
    ...pagedProposed(),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('1')
        expect(columnTexts(canvasElement, 'Referendum')).toHaveLength(20)
        expect(pagerHrefs(canvasElement).length).toBeGreaterThan(0)
        expectPagersFit(canvasElement)
    }),
}

export const LastPage: StoryObj = {
    ...pagedProposed({page: lastPage(manyProposed.length)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('2')
        expect(columnTexts(canvasElement, 'Referendum')).toHaveLength(5)
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...pagedProposed({page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No referenda yet.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}
