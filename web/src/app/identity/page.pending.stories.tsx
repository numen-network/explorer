import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD, numn, person} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import IdentityPage from './page'
import {EVERY_VERDICT, U128_MAX, bare, identities, registered, request, short} from './page.stories.helpers'

export default {title: 'Pages/Identity/Pending', ...pageMeta(IdentityPage)}

const pendingTab = (pending: object[], page = '1') => identities(EVERY_VERDICT, {pending, tab: 'pending', page})

const seat = (index: number) => ({index, account: person(index)})

const cells = (root: HTMLElement, col: number) => within(root).getAllByRole('row').slice(1).map(r => r.children[col].textContent)

export const Empty: StoryObj = {
    ...pendingTab([]),
    play: async ({canvas}) => expect(canvas.getByText('No pending judgement requests yet.')).toBeVisible(),
}

export const One: StoryObj = {
    ...pendingTab([request(registered(40, 'Liquidity'), seat(1), HEAD - 26_000, numn(10))]),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(cells(canvasElement, 2)).toEqual(['Liquidity'])
        expect(cells(canvasElement, 4)).toEqual(['10 NUMN'])
    }),
}

// longest wait first, nameless applicant, retired seat, u128 max fee, zero-fee dispatch without an extrinsic, and null fee
export const EveryCase: StoryObj = {
    ...pendingTab([
        request(registered(41, 'Liquidity'), seat(1), HEAD - 26_000, numn(10)),
        request(bare(42), seat(0), HEAD - 14_000, numn(1)),
        request(registered(43, 'Orbit Labs'), {index: 3, account: null}, HEAD - 9_000),
        request(registered(44, 'Polaris Guild'), seat(2), HEAD - 60, U128_MAX),
        request(registered(45, 'Scheduler Dispatch'), seat(0), HEAD - 30, '0', false),
        request(registered(46, 'Unpriced Request'), seat(1), HEAD - 15, null),
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(cells(canvasElement, 0)).toEqual([`${HEAD - 26_000}-1`, `${HEAD - 14_000}-1`, `${HEAD - 9_000}-1`, `${HEAD - 60}-1`, '—', `${HEAD - 15}-1`])
        expect(cells(canvasElement, 2)).toEqual(['Liquidity', short(bare(42)), 'Orbit Labs', 'Polaris Guild', 'Scheduler Dispatch', 'Unpriced Request'])
        expect(cells(canvasElement, 3)).toEqual(['#1Orbit Labs', '#0Polaris Guild', '#3Retired', `#2${short(person(2))}`, '#0Polaris Guild', '#1Orbit Labs'])
        expect(cells(canvasElement, 4)).toEqual(['10 NUMN', '1 NUMN', '25 NUMN', '≈340.28E NUMN', '0 NUMN', '—'])
    }),
}

const many = Array.from({length: 45}, (_, i) => request(registered(100 + i, `Applicant ${i + 1}`), seat(i % 3), HEAD - 50_000 + i * 1_000))

const expectPendingPage =
    (pageNum: number, rowCount: number): StoryObj['play'] =>
    all(cardsFit, async ({canvas, canvasElement}) => {
        expect(within(canvasElement).getAllByRole('row').slice(1)).toHaveLength(rowCount)
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: new RegExp(`page ${pageNum}$`)})).toHaveAttribute('aria-current', 'page')
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) expect(new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')).toBe('pending')
    })

export const Many: StoryObj = {
    ...pendingTab(many),
    play: expectPendingPage(1, 20),
}

export const Page2: StoryObj = {
    ...pendingTab(many, '2'),
    play: expectPendingPage(2, 20),
}

export const LastPage: StoryObj = {
    ...pendingTab(many, lastPage(many.length)),
    play: expectPendingPage(3, 5),
}

export const EmptyPastLastPage: StoryObj = {
    ...pendingTab(many, '99'),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No pending judgement requests yet.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}
