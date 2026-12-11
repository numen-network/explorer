import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {PEOPLE, acct, chainInfo, identity, paged, subOf} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {results, NOVA, named, WTMRS, SCANNERS, SCAN_TOKENS, pagesTab, long} from './page.stories.helpers'

export default {title: 'Pages/Search/Accounts', ...pageMeta(SearchPage)}

const accountRows = (root: Element) => [...root.querySelectorAll<HTMLElement>('a[href^="/account/"]')]

const hrefs = (accounts: {id: string}[]) => accounts.map(a => `/account/${ss58Encode(a.id, chainInfo.ss58)}`)

export const One: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'accounts'}),
    play: async ({canvasElement}) => expect(accountRows(canvasElement).map(r => r.getAttribute('href'))).toEqual(hrefs([PEOPLE[5]])),
}

export const Empty: StoryObj = {...results('wtmr', [], WTMRS, {tab: 'accounts'}), play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible()}

export const Many: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS),
    play: all(cardsFit, pagesTab('accounts', 3), async ({canvasElement}) => {
        const rows = accountRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(SCANNERS.slice(0, 20)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const PageTwo: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {page: '2'}),
    play: all(pagesTab('accounts', 3), async ({canvasElement}) => {
        expect(accountRows(canvasElement).map(r => r.getAttribute('href'))).toEqual(hrefs(SCANNERS.slice(20, 40)))
        expectPagersFit(canvasElement)
        expectFits(...accountRows(canvasElement))
    }),
}

export const LastPage: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {page: lastPage(SCANNERS.length)}),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = accountRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(SCANNERS.slice(40)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'accounts', page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

// display, sub-identity, username, judgement, and unnamed account rows
export const NameAndIdentityFormats: StoryObj = {
    ...results(
        'satoshi',
        [
            acct(202, identity('Nakamoto Labs'), {username: 'satoshin.numen'}),
            named(3, 'Satoshi Fan Club'),
            acct(204, subOf(PEOPLE[0], 'vault'), {username: 'satoshivault.numen'}),
            acct(206, subOf(PEOPLE[1], 'payments')),
            PEOPLE[8],
            acct(203, identity(null, {judgements: ['KnownGood']}), {username: 'satoshi.anon'}),
            acct(201, {username: 'satoshi.numen'}),
            PEOPLE[2],
        ],
        []
    ),
    play: async ({canvasElement}) => {
        const rows = accountRows(canvasElement)
        expect(rows.map(r => [...r.children].slice(0, -1).map(c => c.textContent))).toEqual([
            ['Nakamoto Labs', 'satoshin.numen'],
            ['Satoshi Fan Club'],
            ['Polaris Guild/vault', 'satoshivault.numen'],
            ['Orbit Labs/payments'],
            ['Polaris Guild/payouts'],
            ['satoshi.anon'],
            ['satoshi.numen'],
            [''],
        ])
        expect(rows.map(r => r.querySelector('svg') != null)).toEqual([true, true, true, true, true, true, false, false])
        expect(rows[7].lastElementChild!.textContent).toMatch(/^nu\w{5}…\w{4}$/)
        expectFits(...rows)
    },
}

export const WellKnownTreasury: StoryObj = {
    ...results('treasury', [PEOPLE[0]], [], {tab: 'accounts'}),
    play: async ({canvas, canvasElement}) => {
        const rows = accountRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual([
            `/account/${ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)}`,
            ...hrefs([PEOPLE[0]]),
        ])
        expect(canvas.getByText('System')).toBeVisible()
        expect(rows[0].textContent).toContain('\u{1F3DB}\u{FE0F}')
        expect(rows[0].querySelector('mark')?.textContent).toBe('Treasury')
        expectFits(...rows)
    },
}

export const WellKnownPrime: StoryObj = {
    ...results('prime', [PEOPLE[1]], [], {tab: 'accounts'}, [], [], [], {
        primeStates: [{account: {id: PEOPLE[0].id}}],
    }),
    play: async ({canvas, canvasElement}) => {
        const rows = accountRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs([PEOPLE[0], PEOPLE[1]]))
        expect(canvas.getByText('System')).toBeVisible()
        expect(rows[0].textContent).toContain('\u{1F511}')
        expect(rows[0].querySelector('mark')?.textContent).toBe('Prime')
        expectFits(...rows)
    },
}

export const SystemAndAuthoritiesPageTwo: StoryObj = {
    ...results('treasury', SCANNERS, [], {tab: 'accounts', page: '2'}, [], [], [], {
        usernameAuthorities: [{id: 'treasury', usernameCount: 4}],
    }),
    play: async ({canvas, canvasElement}) => {
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=accounts"] [data-slot=badge]')!.textContent).toBe('47')
        expect(canvas.queryByText('System')).toBeNull()
        expect(canvas.queryByText('Authority')).toBeNull()
        const rows = accountRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(SCANNERS.slice(20, 40)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    },
}

export const SocialUsernamesAndAuthorities: StoryObj = {
    ...results(
        '.polaris',
        [acct(301, identity('Signal Node', {discord: 'polaris_ops', email: 'ops@mail.polaris.dev'}))],
        [],
        {tab: 'accounts'},
        [],
        [],
        [],
        {
            usernames: [
                {id: 'dup.polaris', status: 'Pending', primary: false, owner: acct(301, identity('Signal Node'))},
                {id: 'active.polaris', status: 'Active', primary: false, owner: acct(302, identity('Vega Relay'))},
                {id: 'pending.polaris', status: 'Pending', primary: false, owner: PEOPLE[2]},
                {id: 'unbinding.polaris', status: 'Unbinding', primary: false, owner: PEOPLE[9]},
            ],
            usernamesConnection: {totalCount: 4},
            usernameAuthorities: [{id: 'polaris', usernameCount: 14}],
        }
    ),
    play: async ({canvas, canvasElement}) => {
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=accounts"] [data-slot=badge]')!.textContent).toBe('5')
        expect(canvas.getByText('Signal Node')).toBeVisible()
        expect(canvas.getByText('Email')).toBeVisible()
        expect(canvas.queryByText('dup.polaris')).toBeNull()
        expect(canvas.getByText('Vega Relay')).toBeVisible()
        expect(canvas.getByText('active.polaris')).toBeVisible()
        expect(canvas.getByText('Pending')).toBeVisible()
        expect(canvas.getByText('Unbinding')).toBeVisible()
        expect(canvas.getByText('Authority')).toBeVisible()
        const rows = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/account/"], a[href^="/usernames"]')]
        expect(rows).toHaveLength(5)
        expect(rows[1].querySelector('[data-slot="badge"]')).toBeNull()
        expect(rows[4].getAttribute('href')).toBe('/usernames?suffix=polaris')
        expect(rows[4].querySelector('mark')?.textContent).toBe('polaris')
        expect(rows[4].textContent).toContain('.polaris')
        expect(rows[4].textContent).toContain('14 usernames')
        expectFits(...rows)
    },
}

export const LongNames: StoryObj = {...long(), play: async ({canvasElement}) => expectFits(...accountRows(canvasElement))}

const EXTRA_USERNAMES = Array.from({length: 25}, (_, i) => ({
    id: `alt${String(i + 1).padStart(2, '0')}.scan`,
    status: i % 5 === 0 ? 'Pending' : 'Active',
    primary: false,
    owner: acct(400 + i),
}))

export const ExtraUsernamesPaginated: StoryObj = {
    ...results('scan', [], [], {tab: 'accounts', page: '2'}, [], [], [], {
        usernames: paged(EXTRA_USERNAMES),
        usernamesConnection: {totalCount: EXTRA_USERNAMES.length},
    }),
    play: all(pagesTab('accounts', 2), async ({canvasElement}) => {
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=accounts"] [data-slot=badge]')!.textContent).toBe('25')
        const rows = accountRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(EXTRA_USERNAMES.slice(20).map(u => u.owner)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

const MIXED_USERNAMES = EXTRA_USERNAMES.slice(0, 20)

export const MixedAccountsAndUsernamesPageTwo: StoryObj = {
    ...results('scan', SCANNERS.slice(0, 25), [], {tab: 'accounts', page: '2'}, [], [], [], {
        usernames: paged(MIXED_USERNAMES),
        usernamesConnection: {totalCount: MIXED_USERNAMES.length},
    }),
    play: all(pagesTab('accounts', 3), async ({canvasElement}) => {
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=accounts"] [data-slot=badge]')!.textContent).toBe('45')
        const rows = accountRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual([
            ...hrefs(SCANNERS.slice(20, 25)),
            ...hrefs(MIXED_USERNAMES.slice(0, 15).map(u => u.owner)),
        ])
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const MixedAccountsAndUsernamesLastPage: StoryObj = {
    ...results('scan', SCANNERS.slice(0, 25), [], {tab: 'accounts', page: '3'}, [], [], [], {
        usernames: paged(MIXED_USERNAMES),
        usernamesConnection: {totalCount: MIXED_USERNAMES.length},
    }),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=accounts"] [data-slot=badge]')!.textContent).toBe('45')
        const rows = accountRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(MIXED_USERNAMES.slice(15).map(u => u.owner)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    },
}

// social-matched headers, unbreakable usernames, and long authority suffixes stay inside 320px cards
export const LongSocialAndUsernameOverflow: StoryObj = {
    ...results(
        'polaris',
        [
            acct(
                310,
                identity('PolarisOperationsSuperLongUnbreakableDisplay', {
                    email: 'ops+verylongunbreakablehandle@sub.polaris-network.example',
                }),
                {username: 'superlongunbreakableprimaryusername.polaris'}
            ),
            acct(
                311,
                identity('Signal Node', {
                    email: 'ops+verylongunbreakablehandle@sub.polaris-network.example',
                }),
                {username: 'unbreakablelongsocialhandlewithoutbreaks.numen'}
            ),
        ],
        [],
        {tab: 'accounts'},
        [],
        [],
        [],
        {
            usernames: [
                {
                    id: 'unbreakablelongsecondaryusernamewithoutbreaks.polaris',
                    status: 'Pending',
                    primary: false,
                    owner: acct(312, identity('OrbitRelayLongUnbreakableName')),
                },
            ],
            usernamesConnection: {totalCount: 1},
            usernameAuthorities: [{id: 'superlongunbreakablepolarisauthoritysuffix', usernameCount: 42}],
        }
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Email')).toBeVisible()
        const rows = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/account/"], a[href^="/usernames"]')]
        expect(rows).toHaveLength(4)
        expectFits(...rows)
    },
}
