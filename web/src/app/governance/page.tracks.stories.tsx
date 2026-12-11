import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {MAX_TRACK_SLOTS} from '@/lib/referendum'
import data, {referenda, referendaCount} from '../../../../mock/data.js'
import {numn, person} from '../../../../mock/fixtures.js'
import {linear, listed, reciprocal, stepped, track} from '../../../../mock/fixtures/governance.js'
import {all, axesLegible, cardsFit, columnTexts, expectLegibleAxes, expectPagersFit, tooltipsInView} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import GovernancePage from './page'

export default {title: 'Pages/Governance/Tracks', ...pageMeta(GovernancePage)}

const tracksTab = (rows: object[], extra: object = {}): StoryObj => ({
    ...pageStory({...data, tracks: listed(rows), tracksConnection: {totalCount: rows.length}, ...extra}, {searchParams: {tab: 'tracks'}}),
    play: rows.length ? axesLegible : undefined,
})

const CURVES = [linear(5e8, 5e8, 1e9), reciprocal('222222224', '333333335', '333333332'), stepped(1e9, 5e8, 1e8, 2e8)]

export const Empty: StoryObj = {
    ...tracksTab([]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('cell', {name: 'None'})).toBeInTheDocument()
        expect(canvasElement.querySelectorAll('[_echarts_instance_]')).toHaveLength(0)
    }),
}

export const One: StoryObj = {
    ...tracksTab(data.tracks.slice(6, 7)),
    play: all(axesLegible, cardsFit, tooltipsInView, async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Atom feed for Small Spender'}))
        const popover = (await within(document.body).findByText('Referenda lifecycle events in Small Spender')).closest('[data-slot="popover-content"]') as HTMLElement
        expect(within(popover).getAllByRole('link', {name: /Open XML/}).map(a => a.getAttribute('href'))).toEqual(['/governance/track/30/atom.xml'])
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(document.querySelector('[data-slot="popover-content"]')).toBeNull())
    }),
}

export const EveryCurve: StoryObj = {
    ...tracksTab([
        ...data.tracks,
        track('40', 'stepped_spender', {maxSpend: numn(50_000), minApproval: stepped(1e9, 5e8, 1e8, 2e8), minSupport: stepped(2e8, 1e7, 5e7, 2.5e8)}),
    ]),
    play: all(axesLegible, cardsFit, tooltipsInView),
}

const extremeTracks = tracksTab([
    track('50', 'fast_track', {preparePeriod: 1, decisionPeriod: 60, confirmPeriod: 6, minEnactmentPeriod: 0, decisionDeposit: '1'}),
    track('51', 'a_track_name_long_enough_to_wrap_inside_its_card_title', {
        maxDeciding: 2_147_483_647,
        maxSpend: '340282366920938463463374607431768211455',
        decisionPeriod: 3_153_600,
        minSupport: reciprocal('1', '1', '0'),
    }),
])

// the widest values keep their separators, slot dots cap at MAX_TRACK_SLOTS, 1 block uses singular and 0 uses plural
export const Extremes: StoryObj = {
    ...extremeTracks,
    play: all(axesLegible, cardsFit, tooltipsInView, async ({canvas, canvasElement, userEvent}) => {
        expect(columnTexts(canvasElement, 'Max spend')).toEqual(['—', '340,282,366,920,938,463,463.374607431768211455 NUMN'])
        expect(columnTexts(canvasElement, 'Deciding')).toEqual(['0 / 10', '0 / 2,147,483,647'])
        expect(columnTexts(canvasElement, 'Submission deposit')).toEqual(['5 NUMN', '5 NUMN'])
        expect(columnTexts(canvasElement, 'Decision deposit')).toEqual(['0.000000000000000001 NUMN', '1,000 NUMN'])
        expect(columnTexts(canvasElement, 'Min enactment')).toEqual(['0s', '10m'])
        expect(canvasElement.querySelectorAll('tbody tr')[1].querySelectorAll('[data-slot=track-slot-idle]')).toHaveLength(MAX_TRACK_SLOTS)
        const headers = [...canvasElement.querySelectorAll('thead th')].map(th => th.textContent)
        const fastRow = canvas.getByRole('cell', {name: 'Fast Track'}).closest('tr')!
        const prepareTrigger = fastRow.children[headers.indexOf('Prepare')].querySelector('[data-slot=tooltip-trigger]')!
        prepareTrigger.scrollIntoView({block: 'nearest', inline: 'center'})
        await userEvent.hover(prepareTrigger)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(/^1 block$/)
        await userEvent.unhover(prepareTrigger)

        const enactmentTrigger = fastRow.children[headers.indexOf('Min enactment')].querySelector('[data-slot=tooltip-trigger]')!
        enactmentTrigger.scrollIntoView({block: 'nearest', inline: 'center'})
        await userEvent.hover(enactmentTrigger)
        await waitFor(() => expect(document.getElementById(enactmentTrigger.getAttribute('aria-describedby')!)!).toHaveTextContent(/^0 blocks$/))
        await userEvent.unhover(enactmentTrigger)
    }),
}

const byIndex = (index: number) => referenda.find(r => r.index === index)!
const occupancyRefs = [
    {...byIndex(6), submitter: person(0)},
    {...byIndex(5), id: '21', index: 21, title: 'Second deciding proposal on medium spender', track: byIndex(6).track, submitter: person(1)},
    {...byIndex(9), id: '22', index: 22, title: 'Lower aye queued proposal', track: byIndex(5).track, inQueue: true, ayes: numn(500_000), submitter: person(2)},
    {...byIndex(9), id: '23', index: 23, title: 'Higher aye queued proposal', track: byIndex(5).track, inQueue: true, ayes: numn(2_000_000), submitter: person(3)},
    ...referenda.filter(r => r.index !== 6),
]

export const Occupancy: StoryObj = {
    ...tracksTab(data.tracks, {
        referendums: ({where}: {where?: {status_eq?: string}}) => occupancyRefs.filter(r => !where?.status_eq || r.status === where.status_eq),
        referendumsConnection: referendaCount(occupancyRefs),
    }),
    play: all(axesLegible, cardsFit, async ({canvasElement, userEvent}) => {
        expect(columnTexts(canvasElement, 'Deciding')).toEqual([
            '0 / 1',
            '0 / 1',
            '0 / 10',
            '0 / 10',
            '0 / 1,000',
            '0 / 1,000',
            '0 / 100',
            '2 / 20',
            '1 / 2',
        ])
        expect(columnTexts(canvasElement, 'Queueing')).toEqual(['0', '0', '0', '0', '0', '0', '0', '0', '2'])
        expect(columnTexts(canvasElement, 'Preparing')).toEqual(['0', '0', '1', '0', '0', '0', '0', '0', '0'])

        const table = canvasElement.querySelector('[data-slot=table]')!
        const trackLinks = [...table.querySelectorAll('tbody tr td:first-child a')]
        expect(trackLinks.map(a => a.getAttribute('href'))).toEqual(data.tracks.map(t => `/governance?track=${t.id}`))

        const th = [...table.querySelectorAll('thead th')][2]
        const thRight = Math.round(th.getBoundingClientRect().right - parseFloat(getComputedStyle(th).paddingRight))
        const rowRights = [...table.querySelectorAll('[data-slot=track-deciding]')].map(el => Math.round(el.getBoundingClientRect().right))
        expect(new Set(rowRights)).toEqual(new Set([thRight]))

        const tipLinks = async (el: Element) => {
            await userEvent.hover(el)
            const links = await waitFor(() => {
                const id = el.getAttribute('aria-describedby')
                expect(id).toBeTruthy()
                return [...document.getElementById(id!)!.querySelectorAll('a')].map(a => [a.textContent, a.nextElementSibling!.textContent])
            })
            await userEvent.unhover(el)
            return links
        }

        const rows = [...table.querySelectorAll('tbody tr')]
        expect(await tipLinks(rows[7].querySelector('[data-slot=track-deciding-count]')!)).toEqual([
            ['#6 · Confirming with approval and support both above their curves', 'Proposer: Polaris Guild · Confirming'],
            ['#21 · Second deciding proposal on medium spender', 'Proposer: Orbit Labs · Deciding'],
        ])
        expect(await tipLinks(rows[8].children[3].querySelector('[data-slot=track-phase-count]')!)).toEqual([
            ['#23 · Higher aye queued proposal', 'Proposer: Redshift · Queueing'],
            ['#22 · Lower aye queued proposal', expect.stringMatching(/^Proposer: nu\w{5}…\w{4} · Queueing$/)],
        ])
        expect(await tipLinks(rows[2].children[4].querySelector('[data-slot=track-phase-count]')!)).toEqual([
            ['#9 · Voting inside the prepare period with the decision deposit already in', expect.stringMatching(/· Preparing$/)],
        ])
    }),
}

// periods that stop between two whole units of time
export const UnevenPeriods: StoryObj = {
    ...tracksTab([track('60', 'uneven_track', {preparePeriod: 540, decisionPeriod: 36_000, confirmPeriod: 2_100, minEnactmentPeriod: 45})]),
    play: async ({canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        const row = canvasElement.querySelector<HTMLTableRowElement>('tbody tr')!
        await expect([...row.cells].slice(-4).map(cell => cell.textContent)).toEqual(['1h 30m', '4d 4h', '5h 50m', '7m 30s'])
    },
}

const manyTracks = tracksTab(Array.from({length: 24}, (_, i) => track(String(i), `track_${i}`, {minApproval: CURVES[i % 3], minSupport: linear(1e9, 0, 2e8 + i * 1e7)})))

// two-digit ids come after the single digits
export const Many: StoryObj = {
    ...manyTracks,
    play: all(axesLegible, cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        await expect(columnTexts(canvasElement, 'Track')).toEqual(Array.from({length: 20}, (_, i) => `Track ${i}`))
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-label$="page 2"]')).toHaveAttribute('href', '/governance?tab=tracks&page=2&size=20')
    }),
}
