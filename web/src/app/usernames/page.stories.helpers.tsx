import {acct, at, chainInfo, HEAD, identity, numn, paged, person} from '../../../../mock/fixtures.js'
import {shortAddr} from '@/components/AddressText'
import {ss58Encode} from '@/lib/ss58'
import {pageStory} from '../../../.storybook/page'

export const U128_MAX = (2n ** 128n - 1n).toString()
export const INT_MAX = 2 ** 31 - 1

export interface Username {
    id: string
    status: string
    suffix: string
    owner: {id: string}
    expiresAt: number | null
    provider: string
    deposit: string | null
    primary: boolean
    grantedBlock: number
    grantedAt: string
}

export interface Authority {
    id: string
    account: {id: string}
    allocation: number
    usernameCount: number
    addedBlock: number | null
    addedAt: string | null
}

export const short = (row: {id: string}) => shortAddr(ss58Encode(row.id, chainInfo.ss58))

export const bare = (n: number) => acct(n, {identityDisplay: null, identityJson: null})

export const NAMED_OWNER = acct(200, identity('Polaris Guild', {judgements: ['KnownGood']}))

export const username = (name: string, owner: {id: string}, traits: object = {}): Username => ({
    id: name,
    suffix: name.slice(name.lastIndexOf('.') + 1),
    owner,
    status: 'Active',
    expiresAt: null,
    provider: 'Allocation',
    deposit: null,
    primary: true,
    grantedBlock: HEAD - 1_000,
    grantedAt: at(HEAD - 1_000),
    ...traits,
})

export const EVERY_USERNAME: Username[] = [
    username('polaris.numen', NAMED_OWNER),
    username('polarispool.numen', NAMED_OWNER, {primary: false, provider: 'AuthorityDeposit', deposit: numn(0.32), grantedBlock: HEAD - 2_000, grantedAt: at(HEAD - 2_000)}),
    username('anon.numen', bare(201), {grantedBlock: HEAD - 3_000, grantedAt: at(HEAD - 3_000)}),
    username('waiting.numen', bare(202), {status: 'Pending', expiresAt: HEAD + 60_000, primary: false, grantedBlock: HEAD - 4_000, grantedAt: at(HEAD - 4_000)}),
    username('leaving.pool', bare(203), {status: 'Unbinding', expiresAt: HEAD + 250_000, provider: 'AuthorityDeposit', deposit: U128_MAX, grantedBlock: HEAD - 5_000, grantedAt: at(HEAD - 5_000)}),
    username('legacy.dot', bare(204), {provider: 'System', grantedBlock: HEAD - 6_000, grantedAt: at(HEAD - 6_000)}),
    username(`${'w'.repeat(27)}.numen`, bare(205), {grantedBlock: HEAD - 7_000, grantedAt: at(HEAD - 7_000)}),
]

export const authority = (suffix: string, account: {id: string}, traits: object = {}): Authority => ({
    id: suffix,
    account,
    allocation: 47,
    usernameCount: 3,
    addedBlock: HEAD - 20_000,
    addedAt: at(HEAD - 20_000),
    ...traits,
})

// a suffix the chain started with has no AuthorityAdded behind it
export const EVERY_AUTHORITY: Authority[] = [
    authority('genesis', bare(210), {addedBlock: null, addedAt: null}),
    authority('numen', NAMED_OWNER),
    authority('spent', bare(211), {allocation: 0, usernameCount: 0}),
    authority('maxed', person(1), {allocation: INT_MAX, usernameCount: INT_MAX}),
]

const filterUsernames = (list: Username[], where?: {status_eq?: string; suffix_eq?: string}) =>
    list.filter(u => (where?.status_eq == null || u.status === where.status_eq) && (where?.suffix_eq == null || u.suffix === where.suffix_eq))

export const usernamesPageStory = (
    rows: Username[],
    {
        authorities = EVERY_AUTHORITY,
        matchedAuthorities,
        tab = '',
        page = '1',
        q = '',
        suffix = '',
        status = '',
    }: {
        authorities?: Authority[]
        matchedAuthorities?: Authority[]
        tab?: string
        page?: string
        q?: string
        suffix?: string
        status?: string
    } = {}
) =>
    pageStory(
        {
            usernames: ({where, limit, offset}: {where?: {status_eq?: string; suffix_eq?: string}; limit?: number; offset?: number}) => paged(filterUsernames(rows, where))({limit, offset}),
            usernamesConnection: ({where}: {where?: {status_eq?: string; suffix_eq?: string}}) => ({totalCount: filterUsernames(rows, where).length}),
            usernameAuthorities: ({where, limit, offset}: {where?: Record<string, unknown>; limit?: number; offset?: number}) =>
                paged(where && Object.keys(where).length > 0 && matchedAuthorities ? matchedAuthorities : authorities)({limit, offset}),
            usernameAuthoritiesConnection: ({where}: {where?: Record<string, unknown>}) => ({
                totalCount: (where && Object.keys(where).length > 0 && matchedAuthorities ? matchedAuthorities : authorities).length,
            }),
        },
        {searchParams: {...(tab && {tab}), page, ...(q && {q}), ...(suffix && {suffix}), ...(status && {status})}}
    )
