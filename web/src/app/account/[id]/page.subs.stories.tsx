import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {funds, reservedOf, SUBJECT, subRows} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, hashOf, numn} from '../../../../../mock/fixtures.js'
import {columnTexts, expectFits} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs, IDENTITY_DEPOSIT, named} from './page.stories.helpers'

export default {title: 'Pages/Account/Identity | Sub', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const withSubs = (n: number) => named({...funds(numn(48_210.75), reservedOf(IDENTITY_DEPOSIT, numn(2.01 * n))), depositsJson: [{id: 'subs', amount: numn(2.01 * n)}]})

export const One: StoryObj = {
    ...story({account: withSubs(1), subs: subRows(1)}, {tab: 'subs'}),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, 'Sub identity')).toEqual(['payouts']),
}

export const Many: StoryObj = {
    ...story({account: withSubs(34), subs: subRows(20), counts: {subs: 34}}, {tab: 'subs'}),
    play: async ({canvas, canvasElement}) => {
        const names = columnTexts(canvasElement, 'Sub identity')
        const hashedText = `BlakeTwo256 ${shortHash(hashOf('sub', 1))}`
        expect(names).toHaveLength(20)
        expect(names.at(-1)).toBe(hashedText)
        expectFits(canvas.getByText(hashedText))
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=subs&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=subs&page=2&size=20`)
    },
}
