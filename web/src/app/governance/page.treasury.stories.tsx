import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import data, {referenda} from '../../../../mock/data.js'
import {GENESIS_HASH, HEAD, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {counted, listed, SPEND_STATUSES, spend, spendsInEveryState, spendsInOneBlock} from '../../../../mock/fixtures/governance.js'
import {all, cardsFit, columnTexts, filterOptions, progressIn, tileText} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import GovernancePage from './page'

export default {title: 'Pages/Governance/Treasury spends', ...pageMeta(GovernancePage)}

const treasuryTab = (rows: object[], filters: Record<string, string> = {}, extra: object = {}) =>
    pageStory({...data, treasurySpends: listed(rows), treasurySpendsConnection: counted(rows), ...extra}, {searchParams: {tab: 'treasury', ...filters}})

const headAt = (height: number) => ({
    blocks: ({where}: {where?: {height_eq?: number}} = {}) =>
        where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height, timestamp: new Date().toISOString(), specVersion: 10000}],
})

const spends = Array.from({length: 47}, (_, i) => spend(i, SPEND_STATUSES[(i * 3) % SPEND_STATUSES.length]))

export const Empty: StoryObj = {
    ...treasuryTab([]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No spends yet.')).toBeInTheDocument()
        for (const row of ['Kind', 'Status', 'Track']) expect(await filterOptions(canvasElement, row)).toBeNull()
        expect(tileText(canvasElement, 'Treasury requesting ')).toEqual(['Treasury requesting ', '≈3.4M NUMN', '600K · confirming4 · referenda'])
        expect(tileText(canvasElement, 'To be awarded')).toEqual(['To be awarded', '0 NUMN', '0 · claimable0 · pending'])
        expect(tileText(canvasElement, 'Spend period')).toEqual(['Spend period', '6h 13m / 1d', '74.07% · #1,002,240'])
    }),
}

const AWARD_TIP = 'Approved spends users claim manually, plus local spends awarded at the end of the spend period'
const PERIOD_TIP = 'Approved local spends and bounties are awarded at the end of each spend period'

export const StatusTiles: StoryObj = {
    ...treasuryTab([
        spend(0, 'AssetSpendApproved', {amount: numn(180_000)}),
        spend(1, 'AssetSpendApproved', {amount: numn(70_500.25), validFrom: HEAD + 1_000}),
        spend(2, 'AssetSpendApproved', {amount: numn(500_000), expireAt: HEAD}),
        spend(3, 'Paid', {amount: numn(900_000)}),
        spend(4, 'PaymentFailed', {amount: numn(400_000)}),
        spend(5, 'AssetSpendVoided', {amount: numn(300_000)}),
    ]),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        expect(tileText(canvasElement, 'Treasury requesting ')).toEqual(['Treasury requesting ', '≈3.4M NUMN', '600K · confirming4 · referenda'])
        expect(tileText(canvasElement, 'To be awarded')).toEqual(['To be awarded', '≈250.5K NUMN', '180K · claimable≈70.5K · pending'])
        expect(tileText(canvasElement, 'Spend period')).toEqual(['Spend period', '6h 13m / 1d', '74.07% · #1,002,240'])
        expect(progressIn(canvasElement)[0]).toBeCloseTo((6_400 / 8_640) * 100)

        const reqCard = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].find(c => c.querySelector('[data-slot=card-description]')?.textContent === 'Treasury requesting ')!
        expect(within(reqCard).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['Treasury requesting ', '/governance?type=treasury'],
            ['600K · confirming', '/governance?status=Confirming&type=treasury'],
        ])

        const awardCard = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].find(c => c.querySelector('[data-slot=card-description]')?.textContent === 'To be awarded')!
        expect(within(awardCard).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['180K · claimable', '/governance?tab=treasury&status=Claimable'],
            ['≈70.5K · pending', '/governance?tab=treasury&status=Pending'],
        ])

        await userEvent.hover(canvas.getByLabelText(AWARD_TIP))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(AWARD_TIP)
        await userEvent.hover(canvas.getByLabelText(PERIOD_TIP))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(PERIOD_TIP)
    }),
}

export const LocalApprovedAndFiltered: StoryObj = {
    ...treasuryTab(
        [
            spend(0, 'SpendApproved', {amount: numn(40_000)}),
            spend(1, 'AssetSpendApproved', {amount: numn(100_000)}),
            spend(2, 'AssetSpendApproved', {amount: numn(60_000), validFrom: HEAD + 500}),
            spend(3, 'Paid', {amount: numn(250_000)}),
        ],
        {status: 'Paid'},
        {referendums: listed(referenda.filter(r => r.index === 6))}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Treasury requesting ')).toEqual(['Treasury requesting ', '600K NUMN', '600K · confirming1 · referendum'])
        expect(tileText(canvasElement, 'To be awarded')).toEqual(['To be awarded', '200K NUMN', '100K · claimable60K · pending40K · approved'])
        const awardCard = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].find(c => c.querySelector('[data-slot=card-description]')?.textContent === 'To be awarded')!
        expect(within(awardCard).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['100K · claimable', '/governance?tab=treasury&status=Claimable'],
            ['60K · pending', '/governance?tab=treasury&status=Pending'],
            ['40K · approved', '/governance?tab=treasury&status=Approved'],
        ])
    }),
}

export const PeriodLastBlock: StoryObj = {
    ...treasuryTab([], {}, {...headAt(8_639), referendums: listed(referenda.filter(r => r.status !== 'Ongoing'))}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Treasury requesting ')).toEqual(['Treasury requesting ', '0 NUMN', '0 · confirming0 · referenda'])
        expect(tileText(canvasElement, 'Spend period')).toEqual(['Spend period', '10s / 1d', '99.98% · #8,640'])
    }),
}

export const PeriodStart: StoryObj = {
    ...treasuryTab([], {}, headAt(8_640)),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Spend period')).toEqual(['Spend period', '1d / 1d', '0.00% · #17,280'])
        expect(progressIn(canvasElement)).toEqual([0])
    }),
}

export const One = treasuryTab([spend(0, 'Paid')])

export const EveryStatus = treasuryTab(SPEND_STATUSES.map((status, i) => spend(i, status)))

// one row per state, the status filter counting each state's rows at the indexed head
export const EveryState: StoryObj = {
    ...treasuryTab(spendsInEveryState()),
    play: async ({canvas, canvasElement, userEvent}) => {
        await expect(columnTexts(canvasElement, 'Status')).toEqual(['Approved', 'Pending', 'Claimable', 'Expired', 'Paid', 'Failed', 'Voided'])
        await expect(columnTexts(canvasElement, 'Payout')).toEqual([
            'Awarded in 6h 13m · #1,002,240',
            'Claimable in 2h 46m · #1,001,000',
            'Expires in 29d 14h · #1,255,720',
            'Expired at #1,000,000',
            'Paid at #993,940',
            'Expires in 29d 2h · #1,251,400',
            '—',
        ])
        await expect(columnTexts(canvasElement, 'Referendum')).toEqual([
            '#100 · Audit the PoScan verifier and publish the report',
            '#101 · Port the wallet to iOS and Android',
            '#102 · Translate the docs into Spanish and Portuguese',
            '#103 · Run a public testnet faucet for a year',
            '#104 · Fuzz the spectral3d mesh parser',
            '#105 · Build a block explorer API with rate limits',
            '#106 · Write a hardware wallet integration',
        ])
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['[All]', 'Approved 1', 'Pending 1', 'Claimable 1', 'Expired 1', 'Paid 1', 'Failed 1', 'Voided 1'])
        await userEvent.hover(canvas.getByText('Claimable in 2h 46m · #1,001,000'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Valid from #1,001,000 · Expire at #1,257,160')
        await userEvent.unhover(canvas.getByText('Claimable in 2h 46m · #1,001,000'))
    },
}

// a spend_local dropped from Approvals reads as Voided and leaves To be awarded out of it
export const RemovedLocalApproval: StoryObj = {
    ...treasuryTab([spend(0, 'Removed', {amount: numn(50_000)}), spend(1, 'Awarded', {amount: numn(25_000)})]),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'To be awarded')).toEqual(['To be awarded', '0 NUMN', '0 · claimable0 · pending'])
        await expect(columnTexts(canvasElement, 'Status')).toEqual(['Voided', 'Paid'])
        await expect(columnTexts(canvasElement, 'Payout')).toEqual(['—', 'Paid at #998,260'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['[All]', 'Approved 0', 'Pending 0', 'Claimable 0', 'Expired 0', 'Paid 1', 'Failed 0', 'Voided 1'])
    }),
}

// the longest display name, an untitled referendum, a spend with no referendum on record and amounts
// of nothing, one planck and thirty digits
export const EdgeCases: StoryObj = {
    ...treasuryTab([
        spend(0, 'AssetSpendApproved', {beneficiary: PEOPLE[7]}),
        spend(1, 'Awarded', {referendum: null}),
        spend(2, 'Paid', {amount: '0', referendum: {index: 102, title: null, status: 'Approved', track: {id: '30'}}}),
        spend(3, 'SpendApproved', {amount: '1'}),
        spend(4, 'SpendProcessed', {amount: '123456789012345678901234567890'}),
    ]),
    play: async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Referendum')).toEqual([
            '#100 · Audit the PoScan verifier and publish the report',
            '—',
            '#102',
            '#103 · Run a public testnet faucet for a year',
            '#104 · Fuzz the spectral3d mesh parser',
        ])
    },
}

export const Many = treasuryTab(spends)

// spends and spend_local proposals approved in turn in one block, newest first, each kind's #10 between its #11 and #9
export const InOneBlock: StoryObj = {
    ...treasuryTab(spendsInOneBlock(HEAD - 600, [[11, 'SpendApproved'], [11, 'AssetSpendApproved'], [10, 'SpendApproved'], [10, 'AssetSpendApproved'], [9, 'SpendApproved'], [9, 'AssetSpendApproved']])),
    play: async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Id')).toEqual(['#11', '#11', '#10', '#10', '#9', '#9'])
        await expect(columnTexts(canvasElement, 'Kind')).toEqual(['Local', 'Spend', 'Local', 'Spend', 'Local', 'Spend'])
    },
}

export const Filtered = treasuryTab(spends, {kind: 'spend', status: 'Paid'})

// no spend went through Root, so with Root picked every kind and status counts 0
export const FilteredEmpty: StoryObj = {
    ...treasuryTab(spends, {status: 'Failed', track: '0'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching spends.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Kind')).toEqual(['[All]', 'Local 0', 'Spend 0'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['All', 'Approved 0', 'Pending 0', 'Claimable 0', 'Expired 0', 'Paid 0', '[Failed 0]', 'Voided 0'])
        expect(await filterOptions(canvasElement, 'Track')).toEqual(['All', '[Root 0]', 'Runtime Upgrade 0', 'Wish For Change 0', 'Identity Admin 0', 'Referendum Canceller 0', 'Referendum Killer 0', 'Small Spender 2', 'Medium Spender 2', 'Big Spender 2'])
    },
}
