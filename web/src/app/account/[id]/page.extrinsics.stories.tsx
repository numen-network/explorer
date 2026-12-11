import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {accountExtrinsics, ME, subject, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, rows, transfer} from '../../../../../mock/fixtures.js'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Extrinsics', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)

const expectAccountColumns = (root: HTMLElement) => {
    const headers = within(root)
        .getAllByRole('columnheader')
        .map(h => h.textContent)
    expect(headers).toEqual(['', 'Extrinsic', 'Block', expect.stringMatching(/^Age \| Date \((UTC|Local)\)$/), 'Call', 'Result'])
}

const expectSearchLink = (root: HTMLElement) =>
    expect(within(root).getByRole('link', {name: /Search all extrinsics from this account/})).toHaveAttribute('href', `/extrinsics?signer=${SUBJECT_ADDR}`)

export const Empty: StoryObj = {
    ...story({account: subject({nonce: 0}), transfers: rows(3, (h: number, i: number) => transfer(h, i, {to: ME}))}, {tab: 'extrinsics'}),
    play: async ({canvas, canvasElement}) => {
        expectAccountColumns(canvasElement)
        expect(canvas.getByText('None')).toBeVisible()
        expectSearchLink(canvasElement)
    },
}

export const One: StoryObj = {
    ...story({account: subject({nonce: 1}), extrinsics: accountExtrinsics(1)}, {tab: 'extrinsics'}),
    play: async ({canvasElement}) => {
        expectAccountColumns(canvasElement)
        expect(within(canvasElement).getAllByRole('row')).toHaveLength(2)
        expectSearchLink(canvasElement)
        expect(activePage(canvasElement)).toBe('1')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=extrinsics&`))).toBe(true)
    },
}

export const Many: StoryObj = {
    ...story({account: subject({nonce: 412}), extrinsics: accountExtrinsics(20), counts: {extrinsics: 412}}, {tab: 'extrinsics'}),
    play: async ({canvasElement}) => {
        expectAccountColumns(canvasElement)
        expect(within(canvasElement).getAllByRole('row')).toHaveLength(21)
        expectSearchLink(canvasElement)
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=extrinsics&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=extrinsics&page=2&size=20`)
    },
}

export const Page2: StoryObj = {
    ...story({account: subject({nonce: 412}), extrinsics: accountExtrinsics(20), counts: {extrinsics: 412}}, {tab: 'extrinsics', page: '2'}),
    play: async ({canvasElement}) => {
        expectAccountColumns(canvasElement)
        expect(activePage(canvasElement)).toBe('2')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=extrinsics&`))).toBe(true)
    },
}
