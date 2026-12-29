import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, screen, waitFor, within} from 'storybook/test'
import {account, acct, chainInfo, identity, numn} from '../../../../mock/fixtures.js'
import {validatorEveryStep} from '../../../../mock/fixtures/accounts.js'
import {all, cardsFit, expectPagersFit, expectTimesFit, filterOptions} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import ValidatorsPage from './page'
import {GENESIS, history, staking, withAccount} from './page.stories.helpers'

export default {title: 'Pages/Validators/History', ...pageMeta(ValidatorsPage)}

const timelineItems = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-slot=card] > ol > li')]
const titles = (root: HTMLElement) => timelineItems(root).map(li => li.querySelector('.font-medium')!.textContent)
const labels = (root: HTMLElement) => titles(root).map(t => t!.split(' · ').at(-1))

const at = (id: string, method: string, args: object, timestamp: string, extrinsic: string | null) => {
    const event = {id, indexInBlock: Number(id.split('-')[2]), method, phase: extrinsic == null ? 'Initialization' : 'ApplyExtrinsic', args, extrinsic: extrinsic && {id: extrinsic}, block: {height: Number(id.split('-')[0]), timestamp}}
    return {id, renewals: 0, event, lastEvent: event, genesisLock: null, genesisExempt: null}
}
const [a, b, c, d] = GENESIS.map(g => g.id)
const by = (id: string, step: object) => ({...step, account: {id}})

// mainnet through #307438, the genesis set, four kicks for missed heartbeats
// and four relocks, daily renewals left out
const MAINNET = [
    by(d, at('0000307438-7ae66-000016', 'ValidatorLocked', {who: d, amount: '0', expiryBlock: 1_862_638}, '2026-10-19T11:20:01.158Z', '0000307438-7ae66-000003')),
    by(b, at('0000307438-7ae66-000009', 'ValidatorLocked', {who: b, amount: '0', expiryBlock: 1_862_638}, '2026-10-19T11:20:01.158Z', '0000307438-7ae66-000002')),
    by(c, at('0000307438-7ae66-000002', 'ValidatorLocked', {who: c, amount: '0', expiryBlock: 1_862_638}, '2026-10-19T11:20:01.158Z', '0000307438-7ae66-000001')),
    by(a, at('0000307299-1c428-000002', 'ValidatorLocked', {who: a, amount: '0', expiryBlock: 1_862_499}, '2026-10-19T10:58:43.505Z', '0000307299-1c428-000001')),
    by(c, at('0000298440-46647-000001', 'ValidatorKicked', {who: c, reason: {__kind: 'Offline'}}, '2026-10-18T10:13:11.650Z', null)),
    by(b, at('0000298140-f05ab-000001', 'ValidatorKicked', {who: b, reason: {__kind: 'Offline'}}, '2026-10-18T09:30:11.089Z', null)),
    by(a, at('0000292620-ffde7-000001', 'ValidatorKicked', {who: a, reason: {__kind: 'Offline'}}, '2026-10-17T18:11:11.650Z', null)),
    by(d, at('0000292560-1f5ec-000001', 'ValidatorKicked', {who: d, reason: {__kind: 'Offline'}}, '2026-10-17T18:01:32.081Z', null)),
    ...[d, c, b, a].map(id => by(id, {id: `0000000000-${id}`, renewals: 0, event: null, lastEvent: null, genesisLock: {amount: '0', expiryBlock: 1_555_200}, genesisExempt: true})),
]

const unknownEvent = withAccount(12, at('0000310000-11111-000001', 'ValidatorSlashed', {who: account(12)}, '2026-10-20T00:00:00.000Z', null))
const bareGenesis = by(d, {id: `0000000000-bare-${d}`, renewals: 0, event: null, lastEvent: null, genesisLock: null, genesisExempt: false})

const everyStep = [
    unknownEvent,
    MAINNET[4],
    ...validatorEveryStep()
        .filter(s => s.renewals === 0)
        .map((s, i) => withAccount(i + 1, s)),
    bareGenesis,
]

const many = Array.from({length: 45}, (_, i) => everyStep[i % everyStep.length])

export const Empty: StoryObj = {
    ...history([]),
    play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

export const One: StoryObj = {
    ...history([MAINNET[4]]),
    play: async ({canvasElement}) => expect(labels(canvasElement)).toEqual(['Kicked']),
}

// every Validator event, unknown-method fallback, both kick reasons, named and bare accounts, and both genesis shapes
export const EveryStep: StoryObj = {
    ...history(everyStep),
    play: all(cardsFit, async ({canvasElement}) => {
        expectTimesFit(canvasElement)
        await expect(labels(canvasElement)).toEqual([
            'Validator slashed',
            'Kicked',
            'Exit requested',
            'Exemption granted',
            'Dropped',
            'Locked',
            'Lock released',
            'Kicked',
            'Equivocation reported',
            'Locked',
            'Exemption revoked',
            'Genesis',
            'Genesis',
        ])
        const items = timelineItems(canvasElement)
        for (const item of items) {
            expect(within(item).getAllByRole('link')[0]).toHaveAttribute('href', expect.stringMatching(/^\/account\/nu/))
            expect(within(item).queryByRole('button', {name: 'Copy to clipboard'})).toBeNull()
        }
        await expect(within(items[1]).getByText('Offline')).toBeVisible()
        await expect(within(items[7]).getByText('Equivocation')).toBeVisible()
        await expect(within(items[11]).getByText('Amount')).toBeVisible()
        await expect(within(items[11]).getByText('Lock expiry')).toBeVisible()
        await expect(within(items[11]).getByText('Yes')).toBeVisible()
        await expect(within(items[12]).getByText('No')).toBeVisible()
        expect(within(items[12]).queryByText('Amount')).toBeNull()
        expect(within(items[12]).queryByText('Lock expiry')).toBeNull()
    }),
}

// a network with no genesis time in the config omits the genesis step timestamp
export const GenesisUnconfigured: StoryObj = {
    ...history([bareGenesis], {}, {chainInfos: [{...chainInfo, evmChainId: 320261}]}),
    play: async ({canvasElement}) => {
        await expect(labels(canvasElement)).toEqual(['Genesis'])
        const item = timelineItems(canvasElement)[0]
        await expect(within(item).getByText('No')).toBeVisible()
        expect(within(item).queryByText('Amount')).toBeNull()
        expect(item.textContent).not.toContain('2026-09-14')
        expect(item.textContent).not.toMatch(/\d+[smhd] ago/)
    },
}

// the options are the events the runtime's metadata declares for the pallet
export const EventFilter: StoryObj = {
    ...history(MAINNET.slice(4, 8), {event: 'ValidatorKicked'}),
    play: async ({canvasElement}) => {
        await expect(within(canvasElement).getByRole('combobox', {name: 'Event'})).toHaveTextContent('ValidatorKicked')
        await expect(await filterOptions(canvasElement, 'Event')).toEqual([
            'All',
            'ValidatorLocked',
            'ValidatorExitRequested',
            '[ValidatorKicked]',
            'LockReleased',
            'EquivocationReported',
            'PendingValidatorDropped',
            'StakeExemptSet',
        ])
    },
}

export const InvalidEventFallback: StoryObj = {
    ...history(MAINNET.slice(0, 2), {event: 'NotAnEvent'}),
    play: async ({canvasElement}) => {
        await expect(within(canvasElement).getByRole('combobox', {name: 'Event'})).toHaveTextContent('All')
        const pagerLink = canvasElement.querySelector<HTMLAnchorElement>('[data-slot=pagination] a[href*="page=1"]')!
        const qs = new URL(pagerLink.getAttribute('href')!, 'http://x').searchParams
        expect(qs.get('tab')).toBe('history')
        expect(qs.get('event')).toBeNull()
    },
}

export const Search: StoryObj = {
    ...history(MAINNET.filter(s => s.account.id === a), {q: 'nu2vadtr'}),
    play: async ({canvas}) => expect(canvas.getByPlaceholderText('Search identity, address')).toHaveValue('nu2vadtr'),
}

export const NoMatch: StoryObj = {
    ...history([], {event: 'EquivocationReported', q: 'Orbit'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        await expect(within(canvasElement).getByRole('combobox', {name: 'Event'})).toHaveTextContent('EquivocationReported')
        expect(canvas.getByPlaceholderText('Search identity, address')).toHaveValue('Orbit')
        await expect(canvas.getByText('None')).toBeVisible()
        const pagerLink = canvasElement.querySelector<HTMLAnchorElement>('[data-slot=pagination] a[href*="page=1"]')!
        const qs = new URL(pagerLink.getAttribute('href')!, 'http://x').searchParams
        expect([qs.get('tab'), qs.get('event'), qs.get('q')]).toEqual(['history', 'EquivocationReported', 'Orbit'])
        const router = getRouter()
        await userEvent.click(within(canvasElement).getByRole('combobox', {name: 'Event'}))
        await userEvent.click(await screen.findByRole('option', {name: 'ValidatorKicked'}))
        await expect(router.push).toHaveBeenLastCalledWith('/validators?tab=history&event=ValidatorKicked&q=Orbit', {scroll: false})
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    },
}

export const Many: StoryObj = {
    ...history(many),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-current="page"]')?.textContent).toBe('1')
        expect(timelineItems(canvasElement)).toHaveLength(20)
        expectPagersFit(canvasElement)
    }),
}

export const LastPage: StoryObj = {
    ...history(many, {page: lastPage(many.length)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-current="page"]')?.textContent).toBe('3')
        expect(timelineItems(canvasElement)).toHaveLength(5)
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...history(many, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// widest 32-char display name on a timeline row stays inside the card across every viewport width
export const LongName: StoryObj = {
    ...history([{...MAINNET[4], account: acct(1, identity('W'.repeat(32), {judgements: ['KnownGood']}))}]),
    play: all(cardsFit, async ({canvasElement}) => {
        expectTimesFit(canvasElement)
        expect(timelineItems(canvasElement)).toHaveLength(1)
    }),
}

export const EscrowHistory: StoryObj = {
    ...history([
        withAccount(3, at('0000999981-11111-000001', 'UnbondingScheduled', {amount: numn(270_000), unlockBlock: 1_241_920}, '2026-11-27T12:00:00Z', null)),
        withAccount(3, at('0000999980-11111-000002', 'ValidatorBondIncreased', {added: numn(70_000), totalBond: numn(270_000)}, '2026-11-27T11:59:50Z', null)),
        MAINNET[0],
        withAccount(1, {id: 'genesis', renewals: 0, event: null, lastEvent: null, genesisBond: {amount: '0'}}),
    ], {}, staking),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(labels(canvasElement).slice(0, 2)).toEqual(['Unbonding scheduled', 'Bond increased'])
        expect(canvasElement.textContent).toContain('270,000 NUMN')
        expect(canvasElement.textContent).toContain('#1,241,920')
        expect(timelineItems(canvasElement).at(-1)).not.toHaveTextContent('Stake exempt')
    }),
}

export const HistoricLockFilter: StoryObj = {
    ...history([], {event: 'ValidatorLocked'}, staking),
    play: async ({canvas}) => expect(canvas.getByRole('combobox', {name: 'Event'})).toHaveTextContent('ValidatorLocked'),
}

const hiddenEventFilter = (event: string): StoryObj => ({
    ...history([bareGenesis], {event}, staking),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('combobox', {name: 'Event'})).toHaveTextContent('All')
        const options = await filterOptions(canvasElement, 'Event')
        expect(options).not.toContain(event)
        expect(options).toContain('StateProofFraudSlashed')
        expect(labels(canvasElement)).toEqual(['Genesis'])
    },
})

export const StateProofFilter = hiddenEventFilter('StateProofSubmitted')
export const GrandpaVoteFilter = hiddenEventFilter('GrandpaVoteRecorded')
export const StallPrevoteFilter = hiddenEventFilter('StallPrevoteRecorded')
