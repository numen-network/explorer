import {http, HttpResponse} from 'msw'
import {account, acct, at, chainInfo, HEAD, headUnder, identity, numn, paged, person} from '../../../../mock/fixtures.js'
import {pageStory} from '../../../.storybook/page'

const {blocks} = headUnder(10400)
export const stakingHead = {
    blocks: (args: Parameters<typeof blocks>[0]) => blocks(args).map(row => row.height === HEAD ? {...row, issuanceTotal: numn(80_000_000)} : row),
    chainInfos: [{...chainInfo, totalBondedEscrow: numn(520_000), burnUntil: 4_799_997}],
}

export const staking = {
    ...stakingHead,
    sessions: [{index: 16_666, totalVotingWeight: '520000', totalPaidWeight: '320000', stalledSessions: 0}],
}

const SESSION = Math.floor(HEAD / chainInfo.sessionLength)
export const DAY = 86_400 / chainInfo.blockTime
const LOCK = numn(100_000_000)
export const U128_MAX = (2n ** 128n - 1n).toString()
export const INT_MAX = 2 ** 31 - 1

export const validator = (n: number, traits: object = {}) => ({
    id: account(n),
    account: {...person(n), id: account(n)},
    active: true,
    status: 'Active',
    lockedAmount: LOCK,
    lockExpiry: HEAD + (180 - n) * DAY,
    offences: [] as {kind: string}[],
    kicked: null,
    rejoinCooldown: null as number | null,
    firstSeenBlock: n * 12_000,
    lastActiveSession: SESSION,
    ...traits,
})

export const exempt = {lockedAmount: '0', lockExpiry: null, firstSeenBlock: 0}
export const offences = (offline: number, equivocations = 0) => ({
    offences: [...Array(offline).fill({kind: 'Offline'}), ...Array(equivocations).fill({kind: 'Equivocation'})],
})

// the mainnet genesis set, which missed heartbeats at #292560, #292620, #298140,
// #298200 and #298440
export const GENESIS = [
    {id: '0x0c75ace1a6f6b7857e03f08e170590ed34fbded0b415d37de2dda6c2fa2bf85d', offline: 1},
    {id: '0x0c75ace1f15ade9f7c63fbe5cf37982d9699a2667e14c789f37b5b720cba8e10', offline: 2},
    {id: '0x0c75ace1f34508360008ad6b21df5f69412786019ce84847c8609f239e4d6123', offline: 1},
    {id: '0x0c75ace277b402399cf8fb811b871169e5d675f9f7c5c9a72a72c4bb8044d917', offline: 2},
]
export const genesis = (traits: (g: (typeof GENESIS)[number], i: number) => object) =>
    GENESIS.map((g, i) => validator(0, {...exempt, id: g.id, account: {id: g.id}, ...traits(g, i)}))
export const inactive = (status: string, sessionsAgo: number) => ({active: false, status, lastActiveSession: SESSION - sessionsAgo})
export const kicked = (reason: string, sessionsAgo: number, rejoinCooldown = HEAD + DAY) => ({...inactive('Kicked', sessionsAgo), kicked: {__kind: reason}, rejoinCooldown})
export const released = (sessionsAgo: number) => ({...inactive('Released', sessionsAgo), lockedAmount: '0', lockExpiry: null})

type Row = ReturnType<typeof validator>

interface ValidatorWhere {
    active_eq?: boolean
    status_eq?: string
    account?: {id_eq?: string; OR?: {identityDisplay_containsInsensitive?: string}[]}
}

const matchValidator = (v: Row, where: ValidatorWhere = {}) => {
    if (where.active_eq != null && v.active !== where.active_eq) return false
    if (where.status_eq != null && v.status !== where.status_eq) return false
    if (where.account?.id_eq != null && v.account.id !== where.account.id_eq) return false
    const text = where.account?.OR?.find(c => c.identityDisplay_containsInsensitive != null)?.identityDisplay_containsInsensitive
    if (text != null && !(v.account.identityDisplay ?? '').toLowerCase().includes(text.toLowerCase())) return false
    return true
}

export const validatorCounts = (rows: Row[]) => ({where}: {where?: ValidatorWhere}) => ({
    totalCount: rows.filter(v => matchValidator(v, where)).length,
})

// the tiles and the status select count the validators in counted, telling the
// active ones and each status apart by the filter
export const validators = (rows: Row[], searchParams: Record<string, string> = {}, counted = rows) =>
    pageStory(
        {
            validators: paged(rows),
            validatorStepsConnection: {totalCount: 0},
            validatorsConnection: ({where = {}}: {where?: ValidatorWhere}) => ({
                totalCount: counted.filter(v => (where.active_eq == null || v.active === where.active_eq) && (where.status_eq == null || v.status === where.status_eq)).length,
            }),
        },
        {searchParams}
    )

// answers status and search clauses directly against rows so combined filters narrow both table and counts
export const filteredValidators = (rows: Row[], searchParams: Record<string, string> = {}) =>
    pageStory(
        {
            validators: (args: {where?: ValidatorWhere; limit: number; offset?: number}) => paged(rows.filter(v => matchValidator(v, args.where)))(args),
            validatorStepsConnection: {totalCount: 0},
            validatorsConnection: validatorCounts(rows),
        },
        {searchParams}
    )

export const many = Array.from({length: 46}, (_, i) => {
    const n = i + 1
    if (i < 30) return validator(n, i % 7 === 6 ? exempt : {})
    if (i < 33) return validator(n, {...kicked('Offline', i - 29), ...offences(1)})
    if (i < 35) return validator(n, {...kicked('Equivocation', i - 28), ...offences(0, 1 + (i % 2))})
    return validator(n, released(i * 50))
})


// a step as the history reads it, with the validator it belongs to
export const withAccount = (n: number, step: object) => ({...step, account: {...person(n), id: account(n)}})

export const history = (steps: object[], searchParams: Record<string, string> = {}, data: object = {}) =>
    pageStory(
        {
            validators: [],
            validatorsConnection: {totalCount: 0},
            validatorSteps: paged(steps),
            validatorStepsConnection: {totalCount: steps.length},
            ...data,
        },
        {searchParams: {tab: 'history', ...searchParams}}
    )

// a session as the list reads it, ended unless traits clear endBlock
export const session = (index: number, traits: object = {}) => ({
    index,
    startBlock: index * chainInfo.sessionLength,
    endBlock: (index + 1) * chainInfo.sessionLength - 1,
    timestamp: at(index * chainInfo.sessionLength) as string | null,
    validatorCount: 4,
    offline: 0,
    equivocations: 0,
    kicked: 0,
    ...traits,
})

// the session the head block sits in, still running
export const running = (traits: object = {}) => session(SESSION, {endBlock: null, ...traits})

export const sessions = (rows: {index: number}[], searchParams: Record<string, string> = {}, data: object = {}) =>
    pageStory(
        {
            validators: [],
            validatorsConnection: {totalCount: 0},
            validatorStepsConnection: {totalCount: 0},
            sessionsConnection: {totalCount: rows.length},
            sessions: (args: {limit: number; offset?: number}) => args.limit === 1 ? staking.sessions : paged(rows)(args),
            ...data,
        },
        {
            searchParams: {tab: 'sessions', ...searchParams},
            msw: [http.get('*/api/validators/session/:index', ({params}) => HttpResponse.json(rows.find(s => s.index === Number(params.index))))],
        }
    )
