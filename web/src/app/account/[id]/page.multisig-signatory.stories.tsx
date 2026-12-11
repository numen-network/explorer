import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {funds, memberships, MULTISIG_ENDS, multisigOp, multisigOps, reservedOf, subject, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, numn} from '../../../../../mock/fixtures.js'
import {columnTexts} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs, strip} from './page.stories.helpers'

export default {title: 'Pages/Account/Multisig | As a multisig signatory', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const manySignatoryOps = Array.from({length: 45}, (_, i) => multisigOp(i, MULTISIG_ENDS[i % MULTISIG_ENDS.length]))
const manyMemberships = memberships(45)

// the signatory side opens on the operations, the memberships a tab away
export const Operations: StoryObj = {
    ...story(
        {account: subject({...funds(numn(1250.5), reservedOf(numn(20.088), numn(20.088)))}), multisigOps: multisigOps(), memberships: memberships(3)},
        {tab: 'multisig-signatory'}
    ),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('columnheader', {name: 'Multisig address'})).toBeInTheDocument()
        expect(within(canvasElement).getByRole('columnheader', {name: 'Signed'})).toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Signed')).toEqual(['Signed', 'Signed', 'Not signed', 'Not signed', 'Not signed', 'Not yet'])
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Pending', 'Pending', 'Executed', 'Exec failed', 'Cancelled', 'Pending'])
    },
}

export const OperationsMany: StoryObj = {
    ...story({multisigOps: manySignatoryOps, memberships: memberships(3)}, {tab: 'multisig-signatory'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=multisig-signatory&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=multisig-signatory&page=2&size=20`)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=multisig-signatory&page=3&size=20`)
    },
}

export const OperationsPage2: StoryObj = {
    ...story({multisigOps: manySignatoryOps, memberships: memberships(3)}, {tab: 'multisig-signatory', page: '2'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('2')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=multisig-signatory&`))).toBe(true)
    },
}

// the other view lists each multisig the account signs for, with its pending calls
export const MembershipsView: StoryObj = {
    ...story({multisigOps: multisigOps(), memberships: memberships(3)}, {tab: 'multisig-memberships'}),
    play: async ({canvasElement}) => {
        expect(strip(canvasElement, 'Multisig', 'tab').map(l => l[2])).toEqual([null, 'page'])
        expect(within(canvasElement).getByRole('columnheader', {name: 'Pending'})).toBeInTheDocument()
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(3)
    },
}

export const MembershipsPage2: StoryObj = {
    ...story({multisigOps: multisigOps(), memberships: manyMemberships}, {tab: 'multisig-memberships', page: '2'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('2')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=multisig-memberships&`))).toBe(true)
    },
}

export const MembershipsLastPage: StoryObj = {
    ...story({multisigOps: multisigOps(), memberships: manyMemberships}, {tab: 'multisig-memberships', page: lastPage(manyMemberships.length)}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(5)
        expect(activePage(canvasElement)).toBe('3')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=multisig-memberships&`))).toBe(true)
        expect(within(canvasElement.querySelector<HTMLElement>('[data-slot=pagination]')!).getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    },
}
