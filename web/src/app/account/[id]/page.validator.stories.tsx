import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {fmtInt} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {JJFU_OFFLINE, MADE_UP_EQUIVOCATION, MAX_U128, SUBJECT, validatorRow} from '../../../../../mock/fixtures/accounts.js'
import {at, chainInfo, HEAD, squidId} from '../../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectFits} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs, staked, figure, offenceCounts} from './page.stories.helpers'

export default {title: 'Pages/Account/Validator | Offences', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)

const manyOffences = Array.from({length: 25}, (_, i) => {
    const block = HEAD - (i + 1) * 60
    return {
        id: `${squidId(block, 0)}-${i}`,
        kind: i === 0 ? 'Equivocation' : 'Offline',
        block,
        timestamp: at(block),
        event: {indexInBlock: i === 0 ? 4 : 0, extrinsic: i === 0 ? {id: squidId(block, 2)} : null},
    }
})

// an active validator that has never missed a heartbeat or signed twice
export const ActiveNoOffences: StoryObj = {
    ...story({account: staked(), validator: validatorRow()}, {tab: 'validator'}),
    play: async ({canvasElement}) => {
        await expect(figure(canvasElement, 'Status')).toBe('Active')
        await expect(figure(canvasElement, 'Lock expiry')).toBe('Auto-renews')
        await offenceCounts(canvasElement, '0', '0')
        await expect(within(canvasElement).getByText('No offences yet.')).toBeVisible()
    },
}

export const One: StoryObj = {
    ...story({account: staked(), validator: validatorRow(), offences: JJFU_OFFLINE.slice(0, 1)}, {tab: 'validator'}),
    play: async ({canvasElement}) => {
        await offenceCounts(canvasElement, '1', '0')
        await expect(columnTexts(canvasElement, 'Event')).toEqual(['292620-0'])
        await expect(columnTexts(canvasElement, 'Block')).toEqual(['#292,620'])
        await expect(columnTexts(canvasElement, 'Kind')).toEqual(['Offline'])
        await expect(columnTexts(canvasElement, 'Extrinsic')).toEqual(['—'])
    },
}

export const OfflineAndEquivocation: StoryObj = {
    ...story({account: staked(), validator: validatorRow(), offences: [MADE_UP_EQUIVOCATION, ...JJFU_OFFLINE]}, {tab: 'validator'}),
    play: async ({canvasElement}) => {
        await offenceCounts(canvasElement, '2', '1')
        await expect(columnTexts(canvasElement, 'Event')).toEqual(['293100-4', '292620-0', '292560-0'])
        await expect(columnTexts(canvasElement, 'Block')).toEqual(['#293,100', '#292,620', '#292,560'])
        await expect(columnTexts(canvasElement, 'Kind')).toEqual(['Equivocation', 'Offline', 'Offline'])
        await expect(columnTexts(canvasElement, 'Extrinsic')).toEqual(['293100-2', '—', '—'])
    },
}

export const Many: StoryObj = {
    ...story({account: staked(), validator: validatorRow(), offences: manyOffences}, {tab: 'validator'}),
    play: async ({canvasElement}) => {
        await offenceCounts(canvasElement, '24', '1')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=validator&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=validator&page=2&size=20`)
    },
}

// thirty days on, both misses are still listed but no longer counted
export const OfflineOutsideWindow: StoryObj = {
    ...story({account: staked(), validator: validatorRow(), offences: JJFU_OFFLINE, counts: {Offline: 0}}, {tab: 'validator'}),
    play: async ({canvasElement}) => {
        await offenceCounts(canvasElement, '0', '0')
        await expect(columnTexts(canvasElement, 'Kind')).toEqual(['Offline', 'Offline'])
    },
}

export const Released: StoryObj = {
    ...story({validator: validatorRow({active: false, status: 'Released', lockedAmount: '0', lockExpiry: null, lastActiveSession: 15_210})}, {tab: 'validator'}),
    play: async ({canvasElement}) => {
        await expect(figure(canvasElement, 'Status')).toBe('Released')
        await expect(figure(canvasElement, 'Lock expiry')).toBe('—')
        await expect(figure(canvasElement, 'Rejoin after')).toBe('—')
    },
}

const expectTileFits = (root: HTMLElement, label: string) => {
    const tile = [...root.querySelectorAll<HTMLElement>('[data-slot=card]')].find(c => c.querySelector('[data-slot=card-description]')?.textContent === label)!
    const titles = [...tile.querySelectorAll<HTMLElement>('[data-slot=card-title]')]
    expectFits(tile, ...titles)
    const boxes = titles.map(t => t.getBoundingClientRect()).sort((a, b) => a.top - b.top || a.left - b.left)
    for (let i = 1; i < boxes.length; i++) {
        if (Math.abs(boxes[i].top - boxes[i - 1].top) < 8) {
            expect(boxes[i - 1].right).toBeLessThanOrEqual(boxes[i].left + 0.5)
        }
    }
}

// still serving out the cooldown the kick set
export const KickedOffline: StoryObj = {
    ...story({account: staked(), validator: validatorRow({active: false, status: 'Kicked', kicked: {__kind: 'Offline'}, rejoinCooldown: HEAD + 7_200}), offences: JJFU_OFFLINE}, {tab: 'validator'}),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(figure(canvasElement, 'Status')).toBe('Kicked · Offline')
        await expect(figure(canvasElement, 'Lock expiry')).toBe(`#${fmtInt(HEAD + 120_960)}`)
        await expect(figure(canvasElement, 'Rejoin after')).toBe(`#${fmtInt(HEAD + 7_200)}`)
        expectTileFits(canvasElement, 'Status')
    }),
}

// widest validator status badge alongside u128 max lock stays clear of sibling tile columns at every viewport width
export const KickedEquivocation: StoryObj = {
    ...story(
        {
            account: staked(),
            validator: validatorRow({active: false, status: 'Kicked', kicked: {__kind: 'Equivocation'}, lockedAmount: MAX_U128, rejoinCooldown: HEAD + 7_200}),
            offences: [MADE_UP_EQUIVOCATION],
        },
        {tab: 'validator'}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(figure(canvasElement, 'Status')).toBe('Kicked · Equivocation')
        await expect(figure(canvasElement, 'Locked')).toBe('≈340.28E NUMN')
        await expect(figure(canvasElement, 'Rejoin after')).toBe(`#${fmtInt(HEAD + 7_200)}`)
        expectTileFits(canvasElement, 'Status')
    }),
}
