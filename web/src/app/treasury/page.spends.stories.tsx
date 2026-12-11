import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, screen, within} from 'storybook/test'
import data, {referenda} from '../../../../mock/data.js'
import {at, GENESIS_HASH, HEAD, numn, PEOPLE, squidId} from '../../../../mock/fixtures.js'
import {counted, listed, SPEND_STATUSES, spend, spendDetailsData, spendEvent, spendRemovalCall, spendsInOneBlock} from '../../../../mock/fixtures/governance.js'
import {all, cardsFit, columnTexts, expectPagersFit, filterOptions, progressIn, tileText} from '../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import TreasuryPage from './page'

export default {title: 'Pages/Treasury/Spends', ...pageMeta(TreasuryPage)}

const treasuryTab = (rows: object[], filters: Record<string, string> = {}, extra: object = {}) =>
    pageStory({...data, treasurySpends: listed(rows), treasurySpendsConnection: counted(rows), ...spendDetailsData(rows), ...extra}, {searchParams: {...filters}})

const headAt = (height: number) => ({
    blocks: ({where}: {where?: {height_eq?: number}} = {}) =>
        where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height, timestamp: at(height), specVersion: 10000}],
})

const spends = Array.from({length: 47}, (_, i) => spend(i, SPEND_STATUSES[(i * 3) % SPEND_STATUSES.length]))
const filteredSpends = Array.from({length: 168}, (_, i) => spend(i, SPEND_STATUSES[(i * 3) % SPEND_STATUSES.length]))

export const Empty: StoryObj = {
    ...treasuryTab([], {}, {dailyStats: []}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No spends yet.')).toBeInTheDocument()
        for (const row of ['Kind', 'Status', 'Track']) expect(await filterOptions(canvasElement, row)).toBeNull()
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '—'])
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
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '≈550M NUMN'])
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
            ['180K · claimable', '/treasury?status=Claimable'],
            ['≈70.5K · pending', '/treasury?status=Pending'],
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
            ['100K · claimable', '/treasury?status=Claimable'],
            ['60K · pending', '/treasury?status=Pending'],
            ['40K · approved', '/treasury?status=Approved'],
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

export const One: StoryObj = {
    ...treasuryTab([spend(0, 'Paid')]),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Paid'])
    }),
}

const EVERY_STATE_SPENDS = [
    spend(0, 'SpendApproved', {amount: numn(30_000)}),
    spend(1, 'AssetSpendApproved', {amount: numn(20_000), validFrom: HEAD + 1_000}),
    spend(2, 'AssetSpendApproved', {amount: numn(50_000)}),
    spend(3, 'AssetSpendApproved', {expireAt: HEAD}),
    spend(4, 'SpendProcessed', {expireAt: HEAD - 100, paidAt: null}),
    spend(5, 'Paid'),
    spend(6, 'Awarded'),
    spend(7, 'SpendProcessed', {paidAt: HEAD - 500}),
    spend(8, 'PaymentFailed'),
    spend(9, 'PaymentFailed', {expireAt: HEAD}),
    spend(10, 'AssetSpendVoided'),
    spend(11, 'Removed', {amount: numn(50_000)}),
]

export const EveryState: StoryObj = {
    ...treasuryTab(EVERY_STATE_SPENDS),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        expectPagersFit(canvasElement)
        expect(tileText(canvasElement, 'To be awarded')).toEqual(['To be awarded', '100K NUMN', '50K · claimable20K · pending30K · approved'])
        await expect(columnTexts(canvasElement, 'Status')).toEqual([
            'Approved',
            'Pending',
            'Claimable',
            'Expired',
            'Expired',
            'Paid',
            'Paid',
            'Paid',
            'Failed',
            'Failed',
            'Voided',
            'Voided',
        ])
        await expect(columnTexts(canvasElement, 'Payout')).toEqual([
            'Awarded in 6h 13m · #1,002,240',
            'Claimable in 2h 46m · #1,001,000',
            'Expires in 29d 14h · #1,255,720',
            'Expired at #1,000,000',
            'Expired at #999,900',
            'Paid at #992,500',
            'Paid at #991,060',
            'Paid at #999,500',
            'Expires in 28d 14h · #1,247,080',
            '—',
            '—',
            '—',
        ])
        expect(await filterOptions(canvasElement, 'Kind')).toEqual(['[All]', 'Local 3', 'Spend 9'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual([
            '[All]',
            'Approved 1',
            'Pending 1',
            'Claimable 1',
            'Expired 2',
            'Paid 3',
            'Failed 2',
            'Voided 2',
        ])
        await userEvent.hover(canvas.getByText('Claimable in 2h 46m · #1,001,000'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Valid from #1,001,000 · Expire at #1,257,160')
        await userEvent.unhover(canvas.getByText('Claimable in 2h 46m · #1,001,000'))
    }),
}

export const EdgeCases: StoryObj = {
    ...treasuryTab([
        spend(0, 'AssetSpendApproved', {beneficiary: PEOPLE[7]}),
        spend(1, 'Awarded', {referendum: null}),
        spend(2, 'Paid', {amount: '0', referendum: {index: 102, title: null, status: 'Approved', submitter: null, track: {id: '30'}}}),
        spend(3, 'SpendApproved', {amount: '1'}),
        spend(4, 'SpendProcessed', {amount: '123456789012345678901234567890'}),
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Beneficiary')[0]).toBe('Longest display a chain can hold')
        await expect(columnTexts(canvasElement, 'Referendum')).toEqual([
            '#100 · Audit the PoScan verifier and publish the report',
            '—',
            '#102',
            '#103 · Run a public testnet faucet for a year',
            '#104 · Fuzz the spectral3d mesh parser',
        ])
        await expect(columnTexts(canvasElement, 'Amount')).toEqual([
            '1,000 NUMN',
            '8,919 NUMN',
            '0 NUMN',
            '0.000000000000000001 NUMN',
            '123,456,789,012.34567890123456789 NUMN',
        ])
    }),
}

export const Many: StoryObj = {
    ...treasuryTab(spends),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/treasury?page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...treasuryTab(spends, {page: lastPage(spends.length)}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^3$/)
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    }),
}

export const InOneBlock: StoryObj = {
    ...treasuryTab(spendsInOneBlock(HEAD - 600, [[11, 'SpendApproved'], [11, 'AssetSpendApproved'], [10, 'SpendApproved'], [10, 'AssetSpendApproved'], [9, 'SpendApproved'], [9, 'AssetSpendApproved']])),
    play: async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Id')).toEqual(['#11', '#11', '#10', '#10', '#9', '#9'])
        await expect(columnTexts(canvasElement, 'Kind')).toEqual(['Local', 'Spend', 'Local', 'Spend', 'Local', 'Spend'])
    },
}

export const Filtered: StoryObj = {
    ...treasuryTab(filteredSpends, {kind: 'spend', status: 'Paid', page: '2'}),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        expectPagersFit(canvasElement)
        expect(within(canvasElement).getByRole('combobox', {name: 'Kind'})).toHaveTextContent('Spend')
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('Paid')
        expect(columnTexts(canvasElement, 'Kind')).toEqual(['Spend'])
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Paid'])
        expect(await filterOptions(canvasElement, 'Kind')).toEqual(['All', 'Local 21', '[Spend 21]'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual([
            'All',
            'Approved 0',
            'Pending 0',
            'Claimable 21',
            'Expired 21',
            '[Paid 21]',
            'Failed 21',
            'Voided 21',
        ])
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            '[All]',
            'Root 0',
            'Runtime Upgrade 0',
            'Wish For Change 0',
            'Identity Admin 0',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 7',
            'Medium Spender 7',
            'Big Spender 7',
        ])
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {name: /page 1$/})).toHaveAttribute('href', '/treasury?kind=spend&status=Paid&page=1&size=20')
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^2$/)

        await userEvent.click(within(canvasElement).getByRole('combobox', {name: 'Track'}))
        await userEvent.click(await screen.findByRole('option', {name: /^Small Spender\b/}))
        expect(getRouter().push).toHaveBeenCalledWith('/treasury?kind=spend&status=Paid&track=30', {scroll: false})
    }),
}

export const FilteredEmpty: StoryObj = {
    ...treasuryTab(spends, {status: 'Failed', track: '0'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching spends.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Kind')).toEqual(['[All]', 'Local 0', 'Spend 0'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['All', 'Approved 0', 'Pending 0', 'Claimable 0', 'Expired 0', 'Paid 0', '[Failed 0]', 'Voided 0'])
        expect(await filterOptions(canvasElement, 'Track')).toEqual(['All', '[Root 0]', 'Runtime Upgrade 0', 'Wish For Change 0', 'Identity Admin 0', 'Referendum Canceller 0', 'Referendum Killer 0', 'Small Spender 2', 'Medium Spender 2', 'Big Spender 2'])
    },
}

const FIXED_BASE_MS = Date.parse('2026-11-01T12:00:00.000Z')
const fixedIso = (height: number) => new Date(FIXED_BASE_MS - (HEAD - height) * 10_000).toISOString()

const boundarySpends = [
    spend(3, 'AssetSpendApproved', {block: HEAD - 100, validFrom: HEAD + 1, expireAt: HEAD + 1_001}),
    spend(2, 'AssetSpendApproved', {block: HEAD - 200, validFrom: HEAD, expireAt: HEAD + 1_000}),
    spend(1, 'AssetSpendApproved', {block: HEAD - 300, validFrom: HEAD - 999, expireAt: HEAD + 1}),
    spend(0, 'AssetSpendApproved', {block: HEAD - 400, validFrom: HEAD - 1_000, expireAt: HEAD}),
]

export const WindowBoundaries: StoryObj = {
    ...treasuryTab(boundarySpends, {}, spendDetailsData(boundarySpends, {isoOf: fixedIso})),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        const toggles = canvas.getAllByRole('button', {name: 'expand'})
        expect(toggles).toHaveLength(4)

        const refLink = canvasElement.querySelector<HTMLAnchorElement>('tbody a[href="/referendum/103"]')!
        refLink.addEventListener('click', e => e.preventDefault(), {once: true})
        await userEvent.click(refLink)
        expect(toggles[0]).toHaveAttribute('aria-expanded', 'false')

        for (const btn of toggles) await userEvent.click(btn)
        await cardsFit({canvas, canvasElement, userEvent} as never)

        const windows = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=spend-window]')]
        expect(windows.map(w => w.textContent)).toEqual([
            'Will be valid in 10s99.00% · #1,000,001',
            'Expires in 2h 46m0.00% · #1,001,000',
            'Expires in 10s99.90% · #1,000,001',
            'Already expired#1,000,000',
        ])
        const bars = progressIn(canvasElement).slice(1)
        expect(bars[0]).toBeCloseTo((100 / 101) * 100)
        expect(bars[1]).toBe(0)
        expect(bars[2]).toBeCloseTo((999 / 1_000) * 100)
        expect(bars[3]).toBe(100)

        const panels = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=spend-detail]')]
        const metaRow = (panel: HTMLElement, label: string) =>
            [...panel.querySelectorAll<HTMLElement>('div.border-t')].find(el => el.firstElementChild?.textContent === label)?.lastElementChild?.textContent
        expect(metaRow(panels[0], 'Valid from')).toBe('in 10s · #1,000,001')
        expect(metaRow(panels[0], 'Expire at')).toBe('in 2h 46m · #1,001,001')
        expect(within(panels[1]).getByText('2026-11-01 12:00:00')).toBeInTheDocument()
        expect(within(panels[3]).getByText('2026-11-01 09:13:20')).toBeInTheDocument()
    }),
}

const detailSpends = [
    spend(3, 'SpendProcessed', {block: HEAD - 1_000, validFrom: HEAD - 1_000, expireAt: HEAD + 8_000, paidAt: HEAD - 400}),
    spend(2, 'AssetSpendVoided', {block: HEAD - 2_000, validFrom: HEAD - 2_000, expireAt: HEAD + 7_000}),
    spend(1, 'PaymentFailed', {block: HEAD - 2_200, validFrom: HEAD - 1_000, expireAt: HEAD + 3_000}),
    spend(0, 'PaymentFailed', {block: HEAD - 3_000, validFrom: HEAD - 3_000, expireAt: HEAD}),
    spend(1, 'Removed', {block: HEAD - 800}),
    spend(0, 'Awarded', {block: HEAD - 2_000, paidAt: HEAD - 1_500, referendum: null}),
]

const detailEvents = [
    spendEvent(HEAD - 1_000, 0, 'AssetSpendApproved', {index: 3}, {iso: fixedIso(HEAD - 1_000)}),
    spendEvent(HEAD - 700, 2, 'PaymentFailed', {index: 3, paymentId: 42}, {extrinsic: {id: squidId(HEAD - 700, 1)}, origin: PEOPLE[2], iso: fixedIso(HEAD - 700)}),
    spendEvent(HEAD - 400, 3, 'Paid', {index: 3, paymentId: 43}, {extrinsic: {id: squidId(HEAD - 400, 1)}, origin: PEOPLE[3], iso: fixedIso(HEAD - 400)}),
    spendEvent(HEAD - 200, 1, 'SpendProcessed', {index: 3}, {extrinsic: {id: squidId(HEAD - 200, 1)}, origin: PEOPLE[4], iso: fixedIso(HEAD - 200)}),
    spendEvent(HEAD - 2_000, 0, 'AssetSpendApproved', {index: 2}, {iso: fixedIso(HEAD - 2_000)}),
    spendEvent(HEAD - 1_800, 2, 'AssetSpendVoided', {index: 2}, {extrinsic: {id: squidId(HEAD - 1_800, 1)}, origin: PEOPLE[0], iso: fixedIso(HEAD - 1_800)}),
    spendEvent(HEAD - 2_200, 0, 'AssetSpendApproved', {index: 1}, {iso: fixedIso(HEAD - 2_200)}),
    spendEvent(HEAD - 500, 2, 'PaymentFailed', {index: 1}, {extrinsic: {id: squidId(HEAD - 500, 1)}, origin: PEOPLE[5], iso: fixedIso(HEAD - 500)}),
    spendEvent(HEAD - 3_000, 0, 'AssetSpendApproved', {index: 0}, {iso: fixedIso(HEAD - 3_000)}),
    spendEvent(HEAD - 2_500, 2, 'PaymentFailed', {index: 0}, {extrinsic: {id: squidId(HEAD - 2_500, 1)}, origin: PEOPLE[5], iso: fixedIso(HEAD - 2_500)}),
    spendEvent(HEAD - 800, 0, 'SpendApproved', {proposalIndex: 1}, {iso: fixedIso(HEAD - 800)}),
    spendEvent(HEAD - 2_000, 1, 'SpendApproved', {proposalIndex: 0}, {iso: fixedIso(HEAD - 2_000)}),
    spendEvent(HEAD - 1_500, 1, 'Awarded', {proposalIndex: 0}, {iso: fixedIso(HEAD - 1_500)}),
]

const detailCalls = [
    spendRemovalCall(HEAD - 700, 1, 1, {success: false, origin: PEOPLE[2], iso: fixedIso(HEAD - 700)}),
    spendRemovalCall(HEAD - 600, 2, 1, {success: true, origin: PEOPLE[0], iso: fixedIso(HEAD - 600)}),
]

export const SpendDetails: StoryObj = {
    ...treasuryTab(detailSpends, {}, spendDetailsData(detailSpends, {events: detailEvents, calls: detailCalls, isoOf: fixedIso})),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Paid', 'Voided', 'Failed', 'Failed', 'Voided', 'Paid'])
        expect(columnTexts(canvasElement, 'Payout')).toEqual(['Paid at #999,600', '—', 'Expires in 8h 20m · #1,003,000', '—', '—', 'Paid at #998,500'])

        for (const btn of canvas.getAllByRole('button', {name: 'expand'})) await userEvent.click(btn)
        await cardsFit({canvas, canvasElement, userEvent} as never)

        const panels = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=spend-detail]')]
        const stepTitles = (el: HTMLElement) => [...el.querySelectorAll('ol > li')].map(li => li.querySelector('div.text-sm.font-medium')!.textContent)

        expect(panels[0].querySelector('[data-slot=spend-window]')).toBeNull()
        expect(stepTitles(panels[0])).toEqual(['Processed', 'Paid', 'Payment failed', 'Approved'])
        expect(within(panels[0]).getByText('43')).toBeInTheDocument()
        expect(within(panels[0]).getByText('42')).toBeInTheDocument()
        expect(within(panels[0]).getByRole('link', {name: '999600-1'})).toHaveAttribute('href', '/extrinsic/999600-1')
        expect(within(panels[0]).getByRole('link', {name: '999600-3'})).toHaveAttribute('href', '/event/999600-3')

        expect(panels[1].querySelector('[data-slot=spend-window]')).toBeNull()
        expect(stepTitles(panels[1])).toEqual(['Voided', 'Approved'])
        expect(within(panels[1]).getByText('Polaris Guild')).toBeInTheDocument()

        expect(panels[2].querySelector('[data-slot=spend-window]')?.textContent).toBe('Expires in 8h 20m25.00% · #1,003,000')
        expect(progressIn(panels[2])).toEqual([25])
        expect(stepTitles(panels[2])).toEqual(['Payment failed', 'Approved'])

        expect(panels[3].querySelector('[data-slot=spend-window]')?.textContent).toBe('Already expired#1,000,000')
        expect(progressIn(panels[3])).toEqual([100])
        expect(stepTitles(panels[3])).toEqual(['Payment failed', 'Approved'])

        expect(within(panels[4]).getByRole('heading', {name: 'Metadata'})).toBeInTheDocument()
        expect(within(panels[4]).queryByText('Valid from')).toBeNull()
        expect(within(panels[4]).queryByText('Expire at')).toBeNull()
        expect(stepTitles(panels[4])).toEqual(['Removed', 'Approved'])
        expect(within(panels[4]).getByRole('link', {name: '999400-2'})).toHaveAttribute('href', '/extrinsic/999400-2')
        expect(within(panels[4]).queryByRole('link', {name: '999300-1'})).toBeNull()

        expect(within(panels[5]).queryByRole('heading', {name: 'Metadata'})).toBeNull()
        expect(stepTitles(panels[5])).toEqual(['Awarded', 'Approved'])
    }),
}

const MAX_U128 = '340282366920938463463374607431768211455'

export const ExtremeOverview: StoryObj = {
    ...treasuryTab(
        [
            spend(0, 'SpendApproved', {amount: MAX_U128}),
            spend(1, 'AssetSpendApproved', {amount: MAX_U128}),
            spend(2, 'AssetSpendApproved', {amount: MAX_U128, validFrom: HEAD + 500}),
        ],
        {},
        {
            dailyStats: [{day: '2026-10-01', treasuryPot: MAX_U128}],
            referendums: listed([{...referenda.find(r => r.index === 6)!, proposalAmount: MAX_U128}]),
        }
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '≈340.28E NUMN'])
        expect(tileText(canvasElement, 'Treasury requesting ')).toEqual(['Treasury requesting ', '≈340.28E NUMN', '≈340.28E · confirming1 · referendum'])
        const award = tileText(canvasElement, 'To be awarded')
        expect(award[1]).toContain('NUMN')
        expect(award[2]).toContain('claimable')
        expect(award[2]).toContain('pending')
        expect(award[2]).toContain('approved')
    }),
}

export const SpendDetailEmptyTimeline: StoryObj = {
    ...treasuryTab([spend(0, 'Paid')], {}, {events: [], calls: []}),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
        const panel = canvasElement.querySelector<HTMLElement>('[data-slot=spend-detail]')!
        await expect(within(panel).getByText('None')).toBeVisible()
        await cardsFit({canvas, canvasElement, userEvent} as never)
    }),
}

export const InvalidFilters: StoryObj = {
    ...treasuryTab(EVERY_STATE_SPENDS, {kind: 'bogus', status: 'bogus', track: '999'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Status')).toHaveLength(EVERY_STATE_SPENDS.length)
        expect(within(canvasElement).getByRole('combobox', {name: 'Kind'})).toHaveTextContent('All')
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('All')
        expect(within(canvasElement).getByRole('combobox', {name: 'Track'})).toHaveTextContent('All')
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...treasuryTab(spends, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No spends yet.')).toBeInTheDocument()
        expectPagersFit(canvasElement)
    }),
}
