import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {ME, MULTISIG_ENDS, multisigCall, SIGNATORIES, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {batchAll} from '../../../../../mock/fixtures/blocks.js'
import {chainInfo, PEOPLE} from '../../../../../mock/fixtures.js'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs, summaries, strip, addressOp, asAddress} from './page.stories.helpers'

export default {title: 'Pages/Account/Multisig | As a multisig address', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const ran = multisigCall(ME, batchAll)

// an expanded operation loads its call tree and its signatories with the page
export const OperationCall: StoryObj = {
    ...story({multisigOps: [{...addressOp(2), call: ran.call}], multisigCalls: ran.calls, refs: PEOPLE}, {tab: 'multisig'}),
    play: async ({canvasElement}) => {
        const canvas = within(canvasElement)
        await userEvent.click(await canvas.findByRole('button', {name: 'expand'}))
        expect(canvas.getByRole('heading', {name: 'Approvals'})).toBeVisible()
        expect(canvas.getAllByText('Utility.batch_all')).toHaveLength(2)
        expect(canvas.getAllByText('Balances.transfer_keep_alive')).toHaveLength(ran.calls.length - 1)
    },
}

// each signatory's approvals and openings over the six operations, the tile above them
export const SignatoriesWithTile: StoryObj = {
    ...story({multisigOps: asAddress(MULTISIG_ENDS.length), refs: PEOPLE}, {tab: 'multisig-signatories'}),
    play: async ({canvasElement}) => {
        expect(strip(canvasElement, 'Multisig', 'tab')).toEqual([
            ['multisig', String(MULTISIG_ENDS.length), null],
            ['multisig-signatories', String(SIGNATORIES.length), 'page'],
        ])
        expect(summaries(canvasElement)).toEqual([{Threshold: `3 of ${SIGNATORIES.length}`, Pending: '3', Operations: String(MULTISIG_ENDS.length)}])
        const cells = (i: number) => [...canvasElement.querySelectorAll('tbody tr')].map(tr => tr.children[i].textContent)
        expect(cells(1)).toEqual(['2', '3', '3', '1', '0'])
        expect(cells(2)).toEqual(['2', '2', '2', '0', '0'])
    },
}

const manyOps = asAddress(45)

export const Many: StoryObj = {
    ...story({multisigOps: manyOps}, {tab: 'multisig'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=multisig&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=multisig&page=2&size=20`)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=multisig&page=3&size=20`)
    },
}

export const Page2: StoryObj = {
    ...story({multisigOps: manyOps}, {tab: 'multisig', page: '2'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('2')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=multisig&`))).toBe(true)
    },
}

export const LastPage: StoryObj = {
    ...story({multisigOps: manyOps}, {tab: 'multisig', page: lastPage(manyOps.length)}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(5)
        expect(activePage(canvasElement)).toBe('3')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=multisig&`))).toBe(true)
        expect(within(canvasElement.querySelector<HTMLElement>('[data-slot=pagination]')!).getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    },
}
