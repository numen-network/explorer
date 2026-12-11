import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {HOLDING, holdingRows, NOT_HELD, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo} from '../../../../../mock/fixtures.js'
import {tokenLabels} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, mapped, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Tokens', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)

export const One: StoryObj = {
    ...story({account: mapped(), holdings: [HOLDING]}, {tab: 'holdings'}),
    play: async ({canvasElement}) => {
        expect(tokenLabels(canvasElement)).toEqual(['Wrapped Tumor'])
        expect(activePage(canvasElement)).toBe('1')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=holdings&`))).toBe(true)
    },
}

// a token at a zero balance or with no answer to balanceOf is not listed
export const SkipNotHeld: StoryObj = {
    ...story({account: mapped(), holdings: [HOLDING], notHeld: NOT_HELD}, {tab: 'holdings'}),
    play: async ({canvasElement}) => expect(tokenLabels(canvasElement)).toEqual(['Wrapped Tumor']),
}

export const Many: StoryObj = {
    ...story({account: mapped(), holdings: holdingRows(20), counts: {holdings: 33}}, {tab: 'holdings'}),
    play: async ({canvasElement}) => {
        expect(tokenLabels(canvasElement)).toEqual([
            'A token name long enough to crowd its balance off the row',
            'Orbit Credits',
            ...Array.from({length: 16}, (_, i) => `Token ${String(i + 1).padStart(2, '0')}`),
            'Wrapped Tumor',
            '0xe2e2…e2e2',
        ])
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=holdings&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=holdings&page=2&size=20`)
    },
}

export const Page2: StoryObj = {
    ...story({account: mapped(), holdings: holdingRows(13), counts: {holdings: 33}}, {tab: 'holdings', page: '2'}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getAllByRole('row')).toHaveLength(14)
        expect(activePage(canvasElement)).toBe('2')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=holdings&`))).toBe(true)
    },
}
