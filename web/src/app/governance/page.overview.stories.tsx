import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import data, {referenda} from '../../../../mock/data.js'
import {counted, listed} from '../../../../mock/fixtures/governance.js'
import {all, cardsFit, expectOneLine, tileText} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import GovernancePage from './page'

export default {title: 'Pages/Governance/Overview', ...pageMeta(GovernancePage)}

const byIndex = (index: number) => referenda.find(r => r.index === index)!
const withReferenda = (rows: object[], extra: object = {}) => pageStory({...data, referendums: listed(rows), referendumsConnection: counted(rows), ...extra})
const U128_MAX = (2n ** 128n - 1n).toString()

const cardOf = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll<HTMLElement>('[data-slot=card]')].find(c => c.querySelector('[data-slot=card-description]')?.textContent === label)!

const chipTones = (root: HTMLElement, label: string) =>
    [...cardOf(root, label).querySelectorAll('[data-slot=card-content] > *')].map(el => el.firstElementChild!.className)

// the referendum counts, every ongoing phase link and tone, the ongoing treasury total and its confirming part, the pot and active issuance, and the default header Atom feeds
export const Totals: StoryObj = {
    ...withReferenda([{...byIndex(9), id: '23', index: 23, inQueue: true}, ...referenda]),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        expect(tileText(canvasElement, 'Referenda')).toEqual(['Referenda', '13'])
        expect(tileText(canvasElement, 'Ongoing')).toEqual(['Ongoing', '6', '1 · confirming1 · deciding1 · preparing1 · queueing2 · awaiting deposit'])
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '≈550M NUMN', '≈3.4M · requesting600K · confirming'])
        expect(tileText(canvasElement, 'Active issuance')).toEqual(['Active issuance', '≈52.51M NUMN'])

        const links = within(cardOf(canvasElement, 'Ongoing')).getAllByRole('link')
        expect(links.map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['1 · confirming', '/governance?status=Confirming'],
            ['1 · deciding', '/governance?status=Deciding'],
            ['1 · preparing', '/governance?status=Preparing'],
            ['1 · queueing', '/governance?status=Queueing'],
            ['2 · awaiting deposit', '/governance?status=WaitingForDeposit'],
        ])
        expectOneLine(...links)
        expect(chipTones(canvasElement, 'Ongoing')).toEqual(['text-primary', 'text-primary', 'text-warn', 'text-warn', 'text-warn'])
        expect(chipTones(canvasElement, 'Treasury pot')).toEqual(['text-foreground', 'text-primary'])

        await userEvent.click(canvas.getByRole('button', {name: 'Atom feed'}))
        const popover = (await within(document.body).findByText('Treasury & Bounties')).closest('[data-slot="popover-content"]') as HTMLElement
        expect(within(popover).getAllByRole('link', {name: /Open XML/}).map(a => a.getAttribute('href'))).toEqual([
            '/governance/atom.xml',
            '/treasury/atom.xml',
        ])
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(document.querySelector('[data-slot="popover-content"]')).toBeNull())
    }),
}

// deciding spend proposals without any confirming proposal keep requesting highlighted while confirming stays dim
export const RequestingWithoutConfirming: StoryObj = {
    ...withReferenda([byIndex(5)]),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Referenda')).toEqual(['Referenda', '1'])
        expect(tileText(canvasElement, 'Ongoing')).toEqual(['Ongoing', '1', '0 · confirming1 · deciding0 · preparing0 · queueing0 · awaiting deposit'])
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '≈550M NUMN', '2.5M · requesting0 · confirming'])
        expect(chipTones(canvasElement, 'Ongoing')).toEqual(['text-dim', 'text-primary', 'text-dim', 'text-dim', 'text-dim'])
        expect(chipTones(canvasElement, 'Treasury pot')).toEqual(['text-foreground', 'text-dim'])
    }),
}

// ended treasury referenda add nothing to the ongoing counts or requested amounts
export const NoOngoing: StoryObj = {
    ...withReferenda(referenda.filter(r => r.status !== 'Ongoing')),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Referenda')).toEqual(['Referenda', '7'])
        expect(tileText(canvasElement, 'Ongoing')).toEqual(['Ongoing', '0', '0 · confirming0 · deciding0 · preparing0 · queueing0 · awaiting deposit'])
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '≈550M NUMN', '0 · requesting0 · confirming'])
        expect(chipTones(canvasElement, 'Ongoing')).toEqual(['text-dim', 'text-dim', 'text-dim', 'text-dim', 'text-dim'])
        expect(chipTones(canvasElement, 'Treasury pot')).toEqual(['text-dim', 'text-dim'])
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
        {searchParams: {tab: 'tracks'}}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Treasury pot')).toEqual(['Treasury pot', '≈550M NUMN', '≈680.56E · requesting≈340.28E · confirming'])
        const treasury = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].find(c => c.querySelector('[data-slot=card-description]')?.textContent === 'Treasury pot')!
        expectOneLine(...treasury.querySelectorAll('[data-slot=card-content] > span'))
    }),
}
