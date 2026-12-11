import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {fmtSpan} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {funds, proxyDelegates, proxyDelays, proxyFor, subject, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, numn, person} from '../../../../../mock/fixtures.js'
import {columnTexts} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Proxies', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const proxied = (n: number) => subject({...funds(numn(1250.5), numn(1.75 * n)), depositsJson: [{id: 'proxy', amount: numn(1.75 * n)}]})

export const Out: StoryObj = {
    ...story({account: proxied(1), proxiesOut: proxyDelegates(1)}, {tab: 'proxies'}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('columnheader', {name: 'Delegates to'})).toBeInTheDocument()
        expect(within(canvasElement).queryByRole('columnheader', {name: 'Proxy for'})).toBeNull()
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(1)
        expect(canvasElement.querySelector('[data-slot=pagination]')).toBeNull()
    },
}

export const In: StoryObj = {
    ...story({proxiesIn: proxyFor(2)}, {tab: 'proxies'}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('columnheader', {name: 'Proxy for'})).toBeInTheDocument()
        expect(within(canvasElement).queryByRole('columnheader', {name: 'Delegates to'})).toBeNull()
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(2)
        expect(activePage(canvasElement)).toBe('1')
    },
}

// the same account as an Any proxy twice, told apart by the delay alone
export const SameDelegateTwoDelays: StoryObj = {
    ...story({account: proxied(2), proxiesOut: proxyDelays(person(1), 'Any', [0, 14_400])}, {tab: 'proxies'}),
    play: async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Delegates to')).toEqual(['Orbit Labs', 'Orbit Labs'])
        await expect(columnTexts(canvasElement, 'Type')).toEqual(['Any', 'Any'])
        await expect(columnTexts(canvasElement, 'Delay')).toEqual(['—', `14,400 blocks ≈ ${fmtSpan(14_400 * chainInfo.blockTime)}`])
    },
}

export const Both: StoryObj = {
    ...story({account: proxied(9), proxiesOut: proxyDelegates(9), proxiesIn: proxyFor(3)}, {tab: 'proxies'}),
    play: async ({canvasElement}) => {
        const tables = [...canvasElement.querySelectorAll<HTMLElement>('table')]
        expect(tables).toHaveLength(2)
        expect(within(tables[0]).getByRole('columnheader', {name: 'Delegates to'})).toBeInTheDocument()
        expect(tables[0].querySelectorAll('tbody tr')).toHaveLength(9)
        expect(within(tables[1]).getByRole('columnheader', {name: 'Proxy for'})).toBeInTheDocument()
        expect(tables[1].querySelectorAll('tbody tr')).toHaveLength(3)
        expect(activePage(canvasElement)).toBe('1')
    },
}

// revive runtime wires proxyScopes(true), listing Revive instead of EVM/Ethereum
export const UnderRevive: StoryObj = {
    ...story({account: proxied(1), specVersion: 10200, proxiesOut: [{...proxyDelegates(1)[0], proxyType: 'NonTransfer'}]}, {tab: 'proxies'}),
    play: async ({canvas, userEvent}) => {
        const badge = canvas.getByText('NonTransfer')
        await userEvent.hover(badge)
        const tip = await screen.findByRole('tooltip')
        await expect([...tip.querySelectorAll('span > span')].map(s => s.textContent)).toEqual(['Can call anything except', 'Balances', 'Revive', 'Vesting.vested_transfer'])
        await userEvent.unhover(badge)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    },
}

export const InMany: StoryObj = {
    ...story({proxiesIn: proxyFor(45)}, {tab: 'proxies'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=proxies&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=proxies&page=2&size=20`)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=proxies&page=3&size=20`)
    },
}

export const InPage2: StoryObj = {
    ...story({proxiesIn: proxyFor(45)}, {tab: 'proxies', page: '2'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('2')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=proxies&`))).toBe(true)
    },
}

export const InLastPage: StoryObj = {
    ...story({proxiesIn: proxyFor(45)}, {tab: 'proxies', page: lastPage(45)}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(5)
        expect(activePage(canvasElement)).toBe('3')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=proxies&`))).toBe(true)
        expect(within(canvasElement.querySelector<HTMLElement>('[data-slot=pagination]')!).getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    },
}
