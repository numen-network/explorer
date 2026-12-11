import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {funds, ME, MULTISIG_ENDS, multisigOp, proxyDelegates, reservedOf, subject, SUBJECT, subRows, validatorRow, vote} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, identity, numn, person} from '../../../../../mock/fixtures.js'
import {columnTexts} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, IDENTITY_DEPOSIT, FEE_PAID, named, lock, PARTIAL} from './page.stories.helpers'

export default {title: 'Pages/Account/Locks', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)

export const One: StoryObj = {
    ...story({account: subject({...funds(numn(1250.5), '0', numn(800)), locksJson: [lock('pyconvot', numn(800))]}), votes: [vote(0, {balance: numn(800)})]}, {tab: 'locks'}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Kind')).toEqual(['Frozen'])
        expect(columnTexts(canvasElement, 'Source')).toEqual(['Conviction voting'])
        expect(columnTexts(canvasElement, 'Amount')).toEqual(['800 NUMN'])
        expect(columnTexts(canvasElement, 'Unlocks')).toEqual(['until the votes are removed and the conviction runs out'])
    },
}

const PAYMENTS = {
    holds: [
        {reason: {__kind: 'Preimage', value: {__kind: 'Preimage'}}, amount: numn(50.25)},
        {reason: {__kind: 'Session', value: {__kind: 'Keys'}}, amount: numn(1)},
        {reason: {__kind: 'Revive', value: {__kind: 'CodeUploadDepositReserve'}}, amount: numn(0.307)},
        {reason: {__kind: 'Revive', value: {__kind: 'StorageDepositReserve'}}, amount: numn(0.167)},
    ],
    deposits: [
        {id: 'subs', amount: numn(4.02)},
        {id: 'proxy', amount: numn(3.5)},
        {id: 'announcement', amount: numn(1.25)},
        {id: 'username', amount: numn(7)},
        {id: 'mystery', amount: numn(2)},
    ],
    gov: [
        {kind: 'Submission', amount: numn(5), referendum: {index: 9, status: 'Ongoing'}},
        {kind: 'Decision', amount: numn(1_000), referendum: {index: 9, status: 'Ongoing'}},
        {kind: 'Submission', amount: numn(5), referendum: {index: 8, status: 'Approved'}},
        {kind: 'Submission', amount: numn(5), referendum: {index: 7, status: 'Rejected'}},
        {kind: 'Decision', amount: numn(1_000), referendum: {index: 7, status: 'Rejected'}},
        {kind: 'Submission', amount: numn(5), referendum: {index: 6, status: 'Cancelled'}},
        {kind: 'Submission', amount: numn(5), referendum: {index: 5, status: 'TimedOut'}},
    ],
    bounties: [
        {index: 2, bond: numn(12.4), curatorDeposit: numn(30), proposer: ME, curator: {id: person(4).id}},
        {index: 5, bond: numn(8), curatorDeposit: numn(250), proposer: {id: person(5).id}, curator: ME},
    ],
    children: [{parent: {index: 5}, childIndex: 1, curatorDeposit: numn(25)}],
    pending: [multisigOp(0, MULTISIG_ENDS[0]), multisigOp(1, MULTISIG_ENDS[1])],
}

const RESERVED = reservedOf(
    ...[...PAYMENTS.holds, ...PAYMENTS.deposits, ...PAYMENTS.gov].map(x => x.amount),
    IDENTITY_DEPOSIT,
    FEE_PAID,
    FEE_PAID,
    numn(12.4),
    numn(250),
    numn(25),
    numn(20.088),
    numn(20.088),
    numn(3.33)
)

const EVERY_SOURCE = [
    'Vesting',
    'Validator stake',
    'Conviction voting',
    'democrac',
    'Preimage hold',
    'Session hold',
    'Contract code deposit',
    'Contract storage deposit',
    'Identity deposit',
    'Registrar #1 judgement fee',
    'Retired registrar #3 judgement fee',
    'Sub identity deposits (2)',
    'Proxy deposit (2)',
    'Announcement deposit',
    'Username deposits',
    'mystery',
    'Referendum #9 submission deposit',
    'Referendum #9 decision deposit',
    'Referendum #8 submission deposit',
    'Referendum #7 submission deposit',
    'Referendum #7 decision deposit',
    'Referendum #6 submission deposit',
    'Referendum #5 submission deposit',
    'Bounty #2 proposal deposit',
    'Bounty #5 curator deposit',
    'Child bounty #5-1 curator deposit',
    'Multisig deposit',
    'Unattributed',
]

const EVERY_UNLOCK = [
    'until #1,400,000',
    'until #1,120,960',
    'until the votes are removed and the conviction runs out',
    '—',
    'until the preimage is unnoted',
    '—',
    'until the code is removed',
    'until that storage is freed or the contract is terminated',
    'until the identity is cleared',
    'until the registrar answers or the request is withdrawn',
    'until the request is withdrawn',
    'until those subs are dropped',
    'until the proxies are removed',
    'until the announcements are dispatched or dropped',
    'until those usernames are given up',
    '—',
    'until claimed back after the referendum ends',
    'until claimed back after the referendum ends',
    'Refundable now',
    'Never refunded',
    'Refundable now',
    'Refundable now',
    'Never refunded',
    'until the bounty is funded or rejected',
    'until the curator hands the job back',
    'until the curator hands the job back',
    'until those 2 calls run or are called off',
    'the chain records no reason for a plain reserve',
]

// a row for every source a lock or a reserve can come from, including unknown lock/deposit ids and every refund outcome
export const EverySource: StoryObj = {
    ...story(
        {
            account: named({
                ...identity('Aurora Labs', {judgements: ['Reasonable', 'FeePaid', 'Unknown', 'FeePaid']}),
                ...funds(numn(100_500_000), RESERVED, numn(100_000_000)),
                vestingJson: [PARTIAL],
                locksJson: [lock('vesting', numn(400_000)), lock('validatr', numn(100_000_000)), lock('pyconvot', numn(25_000)), lock('democrac', numn(10))],
                holdsJson: PAYMENTS.holds,
                depositsJson: PAYMENTS.deposits,
            }),
            validator: validatorRow(),
            curated: 1,
            childCurated: 1,
            subs: subRows(2),
            proxiesOut: proxyDelegates(2),
            multisigOps: PAYMENTS.pending,
            govDeposits: PAYMENTS.gov,
            bountyDeposits: PAYMENTS.bounties,
            childBountyDeposits: PAYMENTS.children,
            votes: [vote(0, {balance: numn(25_000)})],
        },
        {tab: 'locks'}
    ),
    play: async ({canvasElement}) => {
        const canvas = within(canvasElement)
        expect(columnTexts(canvasElement, 'Kind')).toEqual([...Array(4).fill('Frozen'), ...Array(EVERY_SOURCE.length - 4).fill('Reserved')])
        expect(columnTexts(canvasElement, 'Source')).toEqual(EVERY_SOURCE)
        expect(columnTexts(canvasElement, 'Unlocks')).toEqual(EVERY_UNLOCK)
        expect(canvas.getByRole('link', {name: 'Identity deposit'})).toHaveAttribute('href', `/account/${SUBJECT_ADDR}?tab=timeline`)
        expect(canvas.getByRole('link', {name: 'Sub identity deposits (2)'})).toHaveAttribute('href', `/account/${SUBJECT_ADDR}?tab=subs`)
        expect(canvas.getByRole('link', {name: 'Proxy deposit (2)'})).toHaveAttribute('href', `/account/${SUBJECT_ADDR}?tab=proxies`)
        expect(canvas.getByRole('link', {name: 'Referendum #7 decision deposit'})).toHaveAttribute('href', '/referendum/7')
        expect(canvas.getByRole('link', {name: 'Bounty #2 proposal deposit'})).toHaveAttribute('href', '/bounty/2')
        expect(canvas.getByRole('link', {name: 'Child bounty #5-1 curator deposit'})).toHaveAttribute('href', '/bounty/5?tab=children')
        expect(canvas.getByRole('link', {name: 'Multisig deposit'})).toHaveAttribute('href', `/account/${SUBJECT_ADDR}?tab=multisig-signatory`)
        expect(canvas.queryByRole('link', {name: 'mystery'})).toBeNull()
    },
}

// vesting and validator locks without an end block fall back to their descriptive freed-by text
export const LocksWithoutExpiry: StoryObj = {
    ...story(
        {
            account: subject({
                ...funds(numn(100_500_000), '0', numn(100_000_000)),
                vestingJson: [],
                locksJson: [lock('vesting', numn(400_000)), lock('validatr', numn(100_000_000))],
            }),
            validator: validatorRow({lockExpiry: null}),
        },
        {tab: 'locks'}
    ),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Source')).toEqual(['Vesting', 'Validator stake'])
        expect(columnTexts(canvasElement, 'Unlocks')).toEqual(['until the schedule finishes paying out', 'until the stake lock expires'])
    },
}

const curating = [[2, 9], [2, 10], [2, 11], [10, 1]].map(([index, childIndex]) => ({parent: {index}, childIndex, curatorDeposit: numn(25)}))

// child bounty deposits go by parent then child, #2-10 between #2-9 and #2-11 and parent #10 after #2
export const ChildBounties: StoryObj = {
    ...story({account: subject(funds(numn(1250.5), numn(100))), childCurated: curating.length, childBountyDeposits: curating}, {tab: 'locks'}),
    play: async ({canvasElement}) =>
        expect(columnTexts(canvasElement, 'Source')).toEqual(['#2-9', '#2-10', '#2-11', '#10-1'].map(child => `Child bounty ${child} curator deposit`)),
}

const singlePending = multisigOp(0, MULTISIG_ENDS[0])

export const SingleMultisigDepositLinksToOp: StoryObj = {
    ...story({account: subject(funds(numn(1250.5), numn(20.088))), multisigOps: [singlePending]}, {tab: 'locks'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByRole('link', {name: 'Multisig deposit'})).toHaveAttribute('href', `/multisig/${singlePending.id}`)
        expect(columnTexts(canvasElement, 'Unlocks')).toEqual(['until that call runs or is called off'])
    },
}
