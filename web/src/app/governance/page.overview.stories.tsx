import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import data, {referenda} from '../../../../mock/data.js'
import {counted, listed} from '../../../../mock/fixtures/governance.js'
import {all, cardsFit, expectOneLine, tileText} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import GovernancePage from './page'

export default {title: 'Pages/Governance/Overview', ...pageMeta(GovernancePage)}

const byIndex = (index: number) => referenda.find(r => r.index === index)!
const withReferenda = (rows: object[], extra: object = {}) => pageStory({...data, referendums: listed(rows), referendumsConnection: counted(rows), ...extra})
const U128_MAX = (2n ** 128n - 1n).toString()

// the referendum counts, each ongoing phase, the ongoing treasury total and its confirming part, and the pot and active issuance of the newest daily stats
export const Totals: StoryObj = {
    ...pageStory(data),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Referenda')).toEqual(['Referenda', '12'])
        expect(tileText(canvasElement, 'Ongoing')).toEqual(['Ongoing', '5', '1 · confirming1 · deciding1 · preparing0 · queueing2 · awaiting deposit'])
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '≈550M NUMN', '≈3.4M · requesting600K · confirming'])
        expect(tileText(canvasElement, 'Active issuance')).toEqual(['Active issuance', '≈52.51M NUMN'])
    }),
}

// every ongoing phase counts its referenda and links to its status filter
export const OngoingPhaseLinks: StoryObj = {
    ...withReferenda([{...byIndex(9), id: '23', index: 23, inQueue: true}, ...referenda]),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Ongoing')).toEqual(['Ongoing', '6', '1 · confirming1 · deciding1 · preparing1 · queueing2 · awaiting deposit'])
        const ongoing = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].find(c => c.querySelector('[data-slot=card-description]')?.textContent === 'Ongoing')!
        const links = within(ongoing).getAllByRole('link')
        expect(links.map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['1 · confirming', '/governance?status=Confirming'],
            ['1 · deciding', '/governance?status=Deciding'],
            ['1 · preparing', '/governance?status=Preparing'],
            ['1 · queueing', '/governance?status=Queueing'],
            ['2 · awaiting deposit', '/governance?status=WaitingForDeposit'],
        ])
        expectOneLine(...links)
    }),
}

// ended treasury referenda add nothing to the ongoing counts or requested amounts
export const NoOngoing: StoryObj = {
    ...withReferenda(referenda.filter(r => r.status !== 'Ongoing')),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Referenda')).toEqual(['Referenda', '7'])
        expect(tileText(canvasElement, 'Ongoing')).toEqual(['Ongoing', '0', '0 · confirming0 · deciding0 · preparing0 · queueing0 · awaiting deposit'])
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '≈550M NUMN', '0 · requesting0 · confirming'])
    }),
}

// before the first daily stats there is no pot to read and no issuance to count, while ongoing requests still sum
export const NoDailyStats: StoryObj = {
    ...pageStory({...data, dailyStats: []}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '—', '≈3.4M · requesting600K · confirming'])
        expect(tileText(canvasElement, 'Active issuance')).toEqual(['Active issuance', '0 NUMN'])
    }),
}

// two ongoing proposals at the u128 ceiling sum past what one proposal can hold
export const ExtremeRequesting: StoryObj = {
    ...pageStory(
        {
            ...data,
            referendums: listed([
                {...byIndex(6), proposalAmount: U128_MAX},
                {...byIndex(5), proposalAmount: U128_MAX},
            ]),
            referendumsConnection: {totalCount: 2},
        },
        {searchParams: {tab: 'delegates'}}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '≈550M NUMN', '≈680.56E · requesting≈340.28E · confirming'])
        const treasury = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].find(c => c.querySelector('[data-slot=card-description]')?.textContent === 'Treasury pot')!
        expectOneLine(...treasury.querySelectorAll('[data-slot=card-content] > span'))
    }),
}
