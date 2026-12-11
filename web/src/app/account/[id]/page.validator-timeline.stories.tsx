import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {GENESIS_BARE, SUBJECT, validatorEveryStep, validatorLifecycle, validatorRounds, validatorRow} from '../../../../../mock/fixtures/accounts.js'
import {at, chainInfo, HEAD, numn, squidId} from '../../../../../mock/fixtures.js'
import {tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs, staked, tileAboveStrip} from './page.stories.helpers'

export default {title: 'Pages/Account/Validator | Timeline', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const DAY = 8_640

const stepItems = (root: HTMLElement) => [...root.querySelectorAll<HTMLLIElement>('[data-slot=card] > ol > li')]
const stepTitles = (root: HTMLElement) => stepItems(root).map(li => li.querySelector('.font-medium')!.textContent)
const stepRow = (root: HTMLElement, label: string) => within(root).getByText(label, {selector: 'dt'}).nextElementSibling!.textContent

const extraEvent = (h: number, index: number, method: string, args: Record<string, unknown>, signed = true) => ({
    id: squidId(h, index),
    indexInBlock: index,
    method,
    phase: signed ? 'ApplyExtrinsic' : 'Initialization',
    args,
    extrinsic: signed ? {id: squidId(h, 1)} : null,
    block: {height: h, timestamp: at(h)},
})

const everyStepWithFallbacks = () => {
    const unknown = extraEvent(HEAD - 10 * DAY, 2, 'ValidatorBondAdjusted', {who: SUBJECT, amount: numn(50_000_000)})
    const kickedOffline = extraEvent(HEAD - 15 * DAY, 1, 'ValidatorKicked', {who: SUBJECT, reason: {__kind: 'Offline'}}, false)
    const renewFirst = extraEvent(HEAD - 21 * DAY, 0, 'ValidatorLocked', {who: SUBJECT, amount: numn(100_000_000), expiryBlock: HEAD + 159 * DAY}, false)
    const renewLast = extraEvent(HEAD - 20 * DAY, 0, 'ValidatorLocked', {who: SUBJECT, amount: numn(100_000_000), expiryBlock: HEAD + 160 * DAY}, false)
    return [
        {id: unknown.id, renewals: 0, event: unknown, lastEvent: unknown, genesisLock: null, genesisExempt: null},
        {id: kickedOffline.id, renewals: 0, event: kickedOffline, lastEvent: kickedOffline, genesisLock: null, genesisExempt: null},
        {id: renewFirst.id, renewals: 1, event: renewFirst, lastEvent: renewLast, genesisLock: null, genesisExempt: null},
        ...validatorEveryStep(),
    ]
}

// the tile speaks for the whole validator, so it sits above the Timeline and Offences strip
export const TileAboveStrip: StoryObj = {
    ...story({account: staked(), validator: validatorRow(), steps: validatorLifecycle()}, {tab: 'validator-timeline'}),
    play: async ({canvasElement}) => expect(tileAboveStrip(canvasElement, 'Status', 'Validator')).toBe(true),
}

export const EmptyPastLastPage: StoryObj = {
    ...story({account: staked(), validator: validatorRow(), steps: [], counts: {validatorSteps: 45}}, {tab: 'validator-timeline', page: '4'}),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Validator')
        expect(within(panel).getByText('None')).toBeVisible()
    },
}

// every step kind, unknown method camelLabel fallback, both kick reasons, renewals=1 and renewals=20 vs locked amount, and genesis details
export const EveryStep: StoryObj = {
    ...story({account: staked(), validator: validatorRow({active: false}), steps: everyStepWithFallbacks()}, {tab: 'validator-timeline'}),
    play: async ({canvasElement}) => {
        await expect(stepTitles(canvasElement)).toEqual([
            'Validator bond adjusted',
            'Kicked',
            'Renewed',
            'Exit requested',
            'Exemption granted',
            'Dropped',
            'Locked',
            'Lock released',
            'Kicked',
            'Equivocation reported',
            'Renewed',
            'Locked',
            'Exemption revoked',
            'Genesis',
        ])
        const items = stepItems(canvasElement)

        // unknown future event falls back to camelLabel
        await expect(stepRow(items[0], 'Amount')).toBe('50,000,000 NUMN')

        // both kick reasons
        await expect(stepRow(items[1], 'Reason')).toBe('Offline')
        await expect(stepRow(items[8], 'Reason')).toBe('Equivocation')

        // renewals=1 threshold shows Renewals + Start time and hides Amount
        await expect(stepRow(items[2], 'Renewals')).toBe('1')
        await expect(within(items[2]).getByText('Start time', {selector: 'dt'})).toBeVisible()
        await expect(within(items[2]).queryByText('Amount', {selector: 'dt'})).toBeNull()

        // renewals=20 multi-renewal also hides Amount
        await expect(stepRow(items[10], 'Renewals')).toBe('20')
        await expect(within(items[10]).queryByText('Amount', {selector: 'dt'})).toBeNull()

        // Locked (renewals=0) shows Amount and hides Start time / Renewals
        await expect(stepRow(items[6], 'Amount')).toBe('100,000,000 NUMN')
        await expect(within(items[6]).queryByText('Start time', {selector: 'dt'})).toBeNull()

        // Genesis step details and bare #0 block link
        const genesis = items.at(-1)!
        await expect(stepRow(genesis, 'Amount')).toBe('0 NUMN')
        await expect(stepRow(genesis, 'Lock expiry')).toBe('#1,555,200')
        await expect(stepRow(genesis, 'Stake exempt')).toBe('Yes')
        await expect(within(genesis).getAllByRole('link').map(a => a.textContent)).toEqual(['#0'])
    },
}

export const GenesisBare: StoryObj = {
    ...story({account: staked(), validator: validatorRow(), steps: GENESIS_BARE}, {tab: 'validator-timeline'}),
    play: async ({canvasElement}) => {
        await expect(stepTitles(canvasElement)).toEqual(['Genesis'])
        await expect([...canvasElement.querySelectorAll('dt')].map(d => d.textContent)).toEqual(['Stake exempt'])
        await expect(stepRow(canvasElement, 'Stake exempt')).toBe('No')
    },
}

export const Many: StoryObj = {
    ...story({account: staked(), validator: validatorRow(), steps: validatorRounds(7), counts: {validatorSteps: 45}}, {tab: 'validator-timeline'}),
    play: async ({canvasElement}) => {
        expect(stepItems(canvasElement)).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=validator-timeline&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=validator-timeline&page=3&size=20`)
    },
}

// an exemption alone leaves no Validator row, so no tile heads the timeline
export const ExemptOnly: StoryObj = {
    ...story({steps: validatorLifecycle().slice(-1)}, {tab: 'validator-timeline'}),
    play: async ({canvasElement}) => {
        await expect(within(canvasElement).queryByText('Offline (30d)')).toBeNull()
        await expect(stepTitles(canvasElement)).toEqual(['Exemption granted'])
    },
}
