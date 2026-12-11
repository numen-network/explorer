import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {funds, subject, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {block, chainInfo, HEAD, numn} from '../../../../../mock/fixtures.js'
import {all, cardsFit, expectFits} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, Spec, build, story, figure, lock, schedule, PARTIAL} from './page.stories.helpers'

export default {title: 'Pages/Account/Vesting', ...pageMeta(AccountPage), decorators: [wellKnown]}

// the index stopped at head while the chain ran on to best
const behind = (spec: Spec, head: {height: number; timestamp: string; specVersion: number}, best: number, searchParams: Record<string, string> = {}) =>
    pageStory({...build(spec), chainInfos: [{...chainInfo, head: best, finalizedHead: head.height - 2}], blocks: () => [head]}, {params: {id: spec.account?.id ?? SUBJECT}, searchParams})

const barParts = (root: HTMLElement) =>
    [...root.querySelectorAll('[data-slot=vesting-bar]')].map(bar =>
        [...bar.children].map(c => ['bg-primary/40', 'bg-primary', 'bg-dim', 'bg-border'].find(bg => c.classList.contains(bg)))
    )

export const One: StoryObj = {
    ...story({account: subject({...funds(numn(1_001_250.5), '0', numn(400_000)), vestingJson: [PARTIAL], locksJson: [lock('vesting', numn(400_000))]})}, {tab: 'vesting'}),
    play: async ({canvasElement}) => {
        await expect(barParts(canvasElement)).toEqual([['bg-primary/40', 'bg-dim']])
    },
}

// nothing unlocked yet, so everything vested so far sits in the lock waiting for vest
export const NeverUnlocked: StoryObj = {
    ...story({account: subject({...funds(numn(1_001_250.5), '0', numn(1_000_000)), vestingJson: [PARTIAL], locksJson: [lock('vesting', numn(1_000_000))]})}, {tab: 'vesting'}),
    play: async ({canvasElement}) => {
        await expect(barParts(canvasElement)).toEqual([['bg-primary', 'bg-dim']])
    },
}

const PAID_OUT = schedule(50_000, 0.25, 700_000)

// 100% vested and never unlocked: entire schedule sits unlockable in the lock
export const FullyVestedNeverUnlocked: StoryObj = {
    ...story({account: subject({...funds(numn(51_250.5), '0', numn(50_000)), vestingJson: [PAID_OUT], locksJson: [lock('vesting', numn(50_000))]})}, {tab: 'vesting'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('100.00% vested')).toBeVisible()
        expect(figure(canvasElement, 'In lock')).toBe('50,000 NUMN')
        expect(figure(canvasElement, 'Unlockable *')).toBe('50,000 NUMN')
        expect(figure(canvasElement, 'Still vesting *')).toBe('0 NUMN')
        expect(barParts(canvasElement)).toEqual([['bg-primary']])
    },
}

// 100% vested and unlocked with no remaining vesting lock entry
export const FullyUnlocked: StoryObj = {
    ...story({account: subject({...funds(numn(51_250.5)), vestingJson: [PAID_OUT], locksJson: []})}, {tab: 'vesting'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('100.00% vested')).toBeVisible()
        expect(figure(canvasElement, 'In lock')).toBe('0 NUMN')
        expect(figure(canvasElement, 'Unlockable *')).toBe('0 NUMN')
        expect(figure(canvasElement, 'Still vesting *')).toBe('0 NUMN')
        expect(barParts(canvasElement)).toEqual([['bg-primary/40']])
    },
}

// what vested since the last vest call is still in the lock, over a schedule yet to start, one under way and one paid out
export const UnlockableByVest: StoryObj = {
    ...story(
        {
            account: subject({
                ...funds(numn(1_171_250.5), '0', numn(700_000)),
                vestingJson: [schedule(120_000, 0.5, HEAD + 10_000), PARTIAL, schedule(50_000, 0.25, 800_000)],
                locksJson: [lock('vesting', numn(700_000))],
            }),
        },
        {tab: 'vesting'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.findByText('520,000 NUMN')).resolves.toBeInTheDocument()
        expect(canvas.getByText('180,000 NUMN')).toBeInTheDocument()
        expect(canvas.getByText('456,000 NUMN')).toBeInTheDocument()
        expect(canvas.getByText('144,000 NUMN')).toBeInTheDocument()
        expect(canvas.getByText('14,000 NUMN')).toBeInTheDocument()
        expect(canvas.getByText('36,000 NUMN')).toBeInTheDocument()
        expect(barParts(canvasElement)).toEqual([['bg-dim'], ['bg-primary/40', 'bg-primary', 'bg-dim'], ['bg-primary/40', 'bg-primary']])
    },
}

// full-precision mainnet amounts keep inside the schedule card at every width, and a 0.07% unlocked sliver still shows
export const FullPrecision: StoryObj = {
    ...story(
        {
            account: subject({
                ...funds('890433818381069939076252', '0', '889683335677682244209740'),
                vestingJson: [{locked: '890383818381069939076252', perBlock: '141169428332868776', startingBlock: 0}],
                locksJson: [lock('vesting', '889683335677682244209740')],
            }),
        },
        {tab: 'vesting'}
    ),
    play: async ({canvas, canvasElement}) => {
        await canvas.findByText('Fully vested at')
        expect(canvas.getByRole('link', {name: '#6,307,200'})).toHaveAttribute('href', '/block/6307200')
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        expect(barParts(canvasElement)).toEqual([['bg-primary/40', 'bg-primary', 'bg-dim']])
        const sliver = canvasElement.querySelector('[data-slot=vesting-bar] > :first-child')!
        expect(sliver.getBoundingClientRect().width).toBeGreaterThanOrEqual(4)
    },
}

// indexed to the middle of the schedule while the chain has run past its end
export const IndexBehind: StoryObj = {
    ...behind(
        {account: subject({...funds(numn(1_001_250.5), '0', numn(700_000)), vestingJson: [PARTIAL], locksJson: [lock('vesting', numn(700_000))]})},
        block(700_000),
        1_500_000,
        {tab: 'vesting'}
    ),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('30.00% vested')).toBeInTheDocument()
        expect(barParts(canvasElement)).toEqual([['bg-primary/40', 'bg-dim']])
    },
}

// a vesting lock smaller than stillVesting clamps Unlockable to 0 instead of printing a negative balance
export const LockBelowStillVesting: StoryObj = {
    ...story({account: subject({...funds(numn(1_001_250.5), '0', numn(100_000)), vestingJson: [PARTIAL], locksJson: [lock('vesting', numn(100_000))]})}, {tab: 'vesting'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(figure(canvasElement, 'In lock')).toBe('100,000 NUMN')
        expect(figure(canvasElement, 'Unlockable *')).toBe('0 NUMN')
        expect(figure(canvasElement, 'Still vesting *')).toBe('400,000 NUMN')
        expect(barParts(canvasElement)).toEqual([['bg-primary/40', 'bg-dim']])
    }),
}
