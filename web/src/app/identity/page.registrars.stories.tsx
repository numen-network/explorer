import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD, person} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import IdentityPage from './page'
import {U128_MAX, INT_MAX, bare, registrar, retired, EVERY_VERDICT, Registrar, identities, short} from './page.stories.helpers'

export default {title: 'Pages/Identity/Registrars', ...pageMeta(IdentityPage)}

const registrarsTab = (registrars: Registrar[], page = '1') => identities(EVERY_VERDICT, {registrars, tab: 'registrars', page})

const cells = (root: HTMLElement, col: number) => within(root).getAllByRole('row').slice(1).map(r => r.children[col].textContent)

export const Empty: StoryObj = {
    ...registrarsTab([]),
    play: async ({canvas}) => expect(canvas.getByText('No registrars yet.')).toBeVisible(),
}

export const One: StoryObj = {
    ...registrarsTab([registrar(0)]),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(cells(canvasElement, 0)).toEqual(['#0'])
        expect(cells(canvasElement, 1)).toEqual(['Polaris Guild'])
        expect(cells(canvasElement, 5)).toEqual(['25 NUMN'])
    }),
}

const BARE_REGISTRAR = bare(55)
const RETIRED_BLOCK = HEAD - 50_000

export const EveryCase: StoryObj = {
    ...registrarsTab([
        registrar(0),
        registrar(1, {fee: '0'}),
        registrar(2, {fee: U128_MAX}),
        registrar(3, {requestCount: 0, givenCount: 0, lastJudgementBlock: null, lastJudgementAt: null}),
        registrar(4, {requestCount: INT_MAX, givenCount: INT_MAX}),
        registrar(5, {account: BARE_REGISTRAR}),
        retired(6, RETIRED_BLOCK),
        retired(7, null),
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = within(canvasElement).getAllByRole('row').slice(1)
        expect(cells(canvasElement, 0)).toEqual(['#0', '#1', '#2', '#3', '#4', '#5', '#6', '#7'])
        expect(cells(canvasElement, 1)).toEqual([
            'Polaris Guild',
            'Orbit Labs',
            short(person(2)),
            'Redshift',
            'Spamlord',
            short(BARE_REGISTRAR),
            `Retired#${RETIRED_BLOCK.toLocaleString('en-US')}`,
            'Retired',
        ])
        expect(within(rows[6].children[1] as HTMLElement).getByRole('link')).toHaveAttribute('href', `/block/${RETIRED_BLOCK}`)
        expect(within(rows[7].children[1] as HTMLElement).queryByRole('link')).toBeNull()
        expect(cells(canvasElement, 2)).toEqual([
            expect.stringMatching(/ago/),
            expect.stringMatching(/ago/),
            expect.stringMatching(/ago/),
            'never',
            expect.stringMatching(/ago/),
            expect.stringMatching(/ago/),
            expect.stringMatching(/ago/),
            expect.stringMatching(/ago/),
        ])
        expect(cells(canvasElement, 3)).toEqual(['20', '57', '94', '0', '2,147,483,647', '25', '62', '99'])
        expect(cells(canvasElement, 4)).toEqual(['20', '56', '92', '0', '2,147,483,647', '24', '60', '96'])
        expect(cells(canvasElement, 5)).toEqual([
            '25 NUMN',
            '0 NUMN',
            '340,282,366,920,938,463,463.374607431768211455 NUMN',
            '25 NUMN',
            '25 NUMN',
            '25 NUMN',
            '—',
            '—',
        ])
    }),
}

const manyRegistrars = Array.from({length: 45}, (_, i) => (i % 5 === 3 ? retired(i, HEAD - 200_000 + i * 1_000) : registrar(i)))

const expectRegistrarsPage =
    (pageNum: number, rowCount: number): StoryObj['play'] =>
    all(cardsFit, async ({canvas, canvasElement}) => {
        expect(within(canvasElement).getAllByRole('row').slice(1)).toHaveLength(rowCount)
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: new RegExp(`page ${pageNum}$`)})).toHaveAttribute('aria-current', 'page')
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) expect(new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')).toBe('registrars')
    })

export const Many: StoryObj = {
    ...registrarsTab(manyRegistrars),
    play: expectRegistrarsPage(1, 20),
}

export const Page2: StoryObj = {
    ...registrarsTab(manyRegistrars, '2'),
    play: expectRegistrarsPage(2, 20),
}

export const LastPage: StoryObj = {
    ...registrarsTab(manyRegistrars, lastPage(manyRegistrars.length)),
    play: expectRegistrarsPage(3, 5),
}
