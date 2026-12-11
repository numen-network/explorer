import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {judgementEntry, seatEntries, seatTimeline, seatVerdicts} from '../../../../../mock/fixtures/accounts.js'
import {HEAD, PEOPLE} from '../../../../../mock/fixtures.js'
import {all, cardsFit, expectFits} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {figure, named, story, tileAboveStrip, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Account/Registrar | Current', ...pageMeta(AccountPage), decorators: [wellKnown]}

const seat = (spec = {}) => story({account: named(), registrar: 2, refs: PEOPLE, seatEvents: seatTimeline(), verdicts: seatVerdicts(), ...spec}, {tab: 'registrar-current'})

const cells = (root: HTMLElement, col: number) => within(root).getAllByRole('row').slice(1).map(r => r.children[col].textContent)

const allCurrentEntries = () => [
    ...seatEntries(),
    {...judgementEntry(PEOPLE[2], 2, HEAD - 3_500, 'FeePaid'), fee: '0'},
    judgementEntry(PEOPLE[3], 2, HEAD - 4_000, 'OutOfDate'),
    judgementEntry(PEOPLE[5], 2, HEAD - 4_500, 'LowQuality'),
    judgementEntry(PEOPLE[6], 2, HEAD - 5_000, 'Verified'),
]

// the tile speaks for the whole seat, so it sits above the Current and History strip and keeps every figure clear of its neighbours
export const TileAboveStrip: StoryObj = {
    ...seat({entries: seatEntries()}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileAboveStrip(canvasElement, 'Pending', 'Registrar')).toBe(true)
        expect(figure(canvasElement, 'Pending')).toBe('1')
        const tile = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].find(c => c.querySelector('[data-slot=card-description]')?.textContent === 'Registrar')!
        const titles = [...tile.querySelectorAll<HTMLElement>('[data-slot=card-title]')]
        expectFits(tile, ...titles)
        const boxes = titles.map(t => t.getBoundingClientRect()).sort((a, b) => a.top - b.top || a.left - b.left)
        for (let i = 1; i < boxes.length; i++) {
            if (Math.abs(boxes[i].top - boxes[i - 1].top) < 8) {
                expect(boxes[i - 1].right).toBeLessThanOrEqual(boxes[i].left + 0.5)
            }
        }
    }),
}

export const Empty: StoryObj = {
    ...seat(),
    play: async ({canvas}) => expect(canvas.getByText('No judgements yet.')).toBeVisible(),
}

export const One: StoryObj = {
    ...seat({entries: seatEntries().slice(0, 1)}),
    play: async ({canvasElement}) => {
        expect(cells(canvasElement, 3)).toEqual(['FeePaid'])
        expect(cells(canvasElement, 4)).toEqual(['12 NUMN'])
    },
}

// waiting requests (including zero fee), every judgement tone, unknown verdict fallback, and the seat judging its own holder with no extrinsic
export const Many: StoryObj = {
    ...seat({entries: allCurrentEntries(), counts: {current: 45}}),
    play: async ({canvasElement}) => {
        expect(cells(canvasElement, 3)).toEqual(['FeePaid', 'KnownGood', 'Reasonable', 'Erroneous', 'FeePaid', 'OutOfDate', 'LowQuality', 'Verified'])
        const rows = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')]
        expect(rows.map(r => r.cells[3].querySelector('[data-slot=badge]')!.getAttribute('data-variant'))).toEqual([
            'idle',
            'pos',
            'pos',
            'neg',
            'idle',
            'warn',
            'neg',
            'idle',
        ])
        expect(cells(canvasElement, 4)).toEqual(['12 NUMN', '—', '—', '—', '0 NUMN', '—', '—', '—'])
        expect(cells(canvasElement, 2)[1]).toBe('self')
        expect(cells(canvasElement, 0)[1]).toBe('—')
        expect(within(canvasElement).getByRole('link', {name: /page 3$/})).toBeVisible()
    },
}
