import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import {all, cardsFit, columnTexts, expectPagersFit, progressIn} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import ValidatorsPage from './page'
import {account, at, chainInfo, HEAD, numn} from '../../../../mock/fixtures.js'
import {INT_MAX, running, session, sessions, stakingHead} from './page.stories.helpers'

export default {title: 'Pages/Validators/Sessions', ...pageMeta(ValidatorsPage)}

export const Empty: StoryObj = {
    ...sessions([]),
    play: all(cardsFit, async ({canvas}) => expect(canvas.getByText('None')).toBeVisible()),
}

// the head sits on the 41st of its session's 60 blocks
export const One: StoryObj = {
    ...sessions([running()]),
    play: async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'ID')).toEqual(['#16,666'])
        await expect(columnTexts(canvasElement, 'Block Begin')).toEqual(['#999,960'])
        await expect(columnTexts(canvasElement, 'Block End')).toEqual([expect.stringMatching(/41 \/ 60$/)])
    },
}

// endBlock switches from progress bar to block link at head, and progress clamps at 100%
export const SessionEndBoundaries: StoryObj = {
    ...sessions([
        session(16_669, {startBlock: HEAD, endBlock: null, timestamp: at(HEAD)}),
        session(16_668, {startBlock: HEAD - 39, endBlock: HEAD + 1, timestamp: at(HEAD - 39)}),
        session(16_667, {startBlock: HEAD - 59, endBlock: null, timestamp: at(HEAD - 59)}),
        session(16_666, {startBlock: HEAD - 74, endBlock: null, timestamp: at(HEAD - 74)}),
        session(16_665, {startBlock: HEAD - 59, endBlock: HEAD, timestamp: at(HEAD - 59)}),
    ]),
    play: async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Block End')).toEqual([
            expect.stringMatching(/1 \/ 60$/),
            expect.stringMatching(/40 \/ 60$/),
            expect.stringMatching(/60 \/ 60$/),
            expect.stringMatching(/75 \/ 60$/),
            '#1,000,000',
        ])
        const bars = progressIn(canvasElement)
        expect(bars).toHaveLength(4)
        expect(bars[0]).toBeCloseTo(100 / 60, 2)
        expect(bars[1]).toBeCloseTo(4000 / 60, 2)
        expect(bars[2]).toBe(100)
        expect(bars[3]).toBe(100)
    },
}

// mid-session equivocation awaiting session end alongside ended offline kicks and a clean session
export const SessionOffences: StoryObj = {
    ...sessions([
        running({equivocations: 1}),
        session(4_876, {timestamp: '2026-10-17T18:01:32.081Z', offline: 2, kicked: 1}),
        session(4_875, {timestamp: '2026-10-17T17:51:48.920Z', offline: 1, kicked: 1}),
        session(4_874, {timestamp: '2026-10-17T17:42:30.795Z'}),
    ]),
    play: async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Block End')).toEqual([expect.stringMatching(/41 \/ 60$/), '#292,619', '#292,559', '#292,499'])
        await expect(columnTexts(canvasElement, /^Offline/)).toEqual(['0', '2', '1', '0'])
        await expect(columnTexts(canvasElement, /^Equivocations/)).toEqual(['1', '0', '0', '0'])
        await expect(columnTexts(canvasElement, /^Kicked/)).toEqual(['0', '1', '1', '0'])
    },
}

const genesis = [session(1), session(0, {timestamp: null})]

// genesis carries no timestamp, so its session takes the config's genesis time
export const GenesisSession: StoryObj = {
    ...sessions(genesis),
    play: async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Block Begin')).toEqual(['#60', '#0'])
        await expect(columnTexts(canvasElement, /^Age/).at(-1)).toContain('| 2026-09-14 01:00:00')
    },
}

// a network with no genesis time in the config, like the testnet, shows the empty mark
export const GenesisSessionUnconfigured: StoryObj = {
    ...sessions(genesis, {}, {chainInfos: [{...chainInfo, evmChainId: 320261}]}),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, /^Age/).at(-1)).toBe('—'),
}

const many = [running(), ...Array.from({length: 44}, (_, i) => session(16_665 - i, i % 9 === 4 ? {offline: 1} : {}))]

export const Many: StoryObj = {
    ...sessions(many),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-current="page"]')?.textContent).toBe('1')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expectPagersFit(canvasElement)
    }),
}

export const Page2: StoryObj = {
    ...sessions(many, {page: '2'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-current="page"]')?.textContent).toBe('2')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expectPagersFit(canvasElement)
    }),
}

export const LastPage: StoryObj = {
    ...sessions(many, {page: lastPage(many.length)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-current="page"]')?.textContent).toBe('3')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(5)
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...sessions(many, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const ExtremeNumbers: StoryObj = {
    ...sessions([
        session(INT_MAX, {
            startBlock: INT_MAX - 59,
            endBlock: INT_MAX,
            validatorCount: INT_MAX,
            offline: INT_MAX,
            equivocations: INT_MAX,
            kicked: INT_MAX,
        }),
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'ID')).toEqual(['#2,147,483,647'])
        await expect(columnTexts(canvasElement, 'Validators')).toEqual(['2,147,483,647'])
    }),
}

export const AtListCap: StoryObj = {
    ...sessions(many.slice(0, 20), {}, {sessionsConnection: {totalCount: 10_000}}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByText('Latest 10,000')).toBeNull()
        expect(canvasElement.querySelector('[data-slot=pagination] a[href*="page=500"]')).not.toBeNull()
        expectPagersFit(canvasElement)
    },
}

export const CappedAt10k: StoryObj = {
    ...sessions([], {page: '999'}, {sessions: many.slice(0, 20), sessionsConnection: {totalCount: 10_001}}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-current="page"]')?.textContent).toBe('500')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expectPagersFit(canvasElement)
    },
}

export const SessionRewards: StoryObj = {
    ...sessions([
        running(),
        session(16_665, {rewardsPaid: numn(451.2), rewardsToTreasury: numn(150.4)}),
        session(16_664, {rewardsPaid: '0', rewardsToTreasury: numn(600)}),
        session(16_663, {rewardsPaid: '0', rewardsToTreasury: '0'}),
        session(14_999, {offline: 1}),
    ], {}, stakingHead),
    play: all(cardsFit, async ({canvasElement, userEvent}) => {
        expect(columnTexts(canvasElement, /^Rewards/)).toEqual(['—', '601.6 NUMN', '600 NUMN', '0 NUMN', '—'])
        expect(columnTexts(canvasElement, /^Offline/).at(-1)).toBe('1')
        expect(canvasElement.querySelector('thead th:last-child')?.textContent).toMatch(/^Rewards/)
        expect(canvasElement.querySelector('td:last-child [role=progressbar]')).toBeNull()
        const target = canvasElement.querySelector<HTMLElement>('tbody tr:nth-child(2) td:last-child [tabindex]')!
        target.scrollIntoView({inline: 'end', block: 'center'})
        await userEvent.hover(target)
        const tip = await screen.findByRole('tooltip')
        expect(tip).toHaveTextContent('451.2 NUMN')
        expect(tip).toHaveTextContent('75.00%')
        expect(tip).toHaveTextContent('150.4 NUMN')
        expect(tip).toHaveTextContent('25.00%')
        await userEvent.unhover(target)
    }),
}

export const SessionChecks: StoryObj = {
    ...sessions([session(16_665, {
        validatorCount: 2, paidCount: 1, totalVotingWeight: '400000', totalPaidWeight: '200000',
        assessedCount: 2, qualifiedCount: 1, finalityAdvanced: true, proofFrauds: 1, kickBreaker: {id: '1'},
        duties: [
            {validator: {account: {id: account(1)}}, votingWeight: '200000', paidWeight: '200000', voted: false, voteExempt: true, proof1: {challenged: false}, proof2: {challenged: false}, qualified: true},
            {validator: {account: {id: account(2)}}, votingWeight: '200000', paidWeight: '0', voted: true, voteExempt: false, proof1: {challenged: true}, proof2: null, qualified: false},
        ],
        payouts: [{validator: {id: account(1)}, amount: numn(200)}],
        rewardsPaid: numn(200),
    })], {}, stakingHead),
    play: all(cardsFit, async ({canvas, userEvent, canvasElement}) => {
        expect(columnTexts(canvasElement, 'Qualified')).toEqual(['50.00%'])
        expect(columnTexts(canvasElement, 'Proof fraud')).toEqual(['1'])
        expect(canvas.queryByText('Offline')).toBeNull()
        await userEvent.click(canvas.getByRole('button', {name: '#16,665'}))
        expect(await canvas.findByText('Checks')).toBeVisible()
        expect(canvas.getAllByText('Vote')).toHaveLength(2)
        expect(canvas.getByRole('group', {name: /Passed.*Exempt/s})).toBeVisible()
        expect(canvas.getByRole('group', {name: /Missed.*Challenged/s})).toBeVisible()
        expect(canvas.getByText('0.00%')).toBeVisible()
    }),
}
