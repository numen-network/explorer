import {hexToBytes} from '@noble/hashes/utils.js'
import {expect, userEvent, within} from 'storybook/test'
import {blake2_256} from '@/lib/hash'
import data from '../../../../../mock/data.js'
import {HEAD, numn, PEOPLE} from '../../../../../mock/fixtures.js'
import {proposal} from '../../../../../mock/fixtures/governance.js'
import {tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import ReferendumPage from './page'
import {curated, curatedCase, story, treasurySpend, withPlay} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Call', ...pageMeta(ReferendumPage)}

export const SingleCall = withPlay(curatedCase(0, 'call'), async ({canvasElement}) => {
    const panel = within(tabPanel(canvasElement, 'Referendum'))
    await expect(panel.getByRole('button', {name: 'Treasury.spend', expanded: true})).toBeVisible()
    await expect(panel.getByText('12,000')).toBeVisible()
    await userEvent.click(panel.getByRole('tab', {name: 'JSON'}))
    await expect(panel.getByText(/"amount"/)).toBeVisible()
    await userEvent.click(panel.getByRole('tab', {name: 'Table'}))
    await expect(panel.getByText('amount')).toBeVisible()
})

export const BatchTree = withPlay(
    story(
        {
            ...curated(5),
            id: '14',
            index: 14,
            title: 'Batch that pays two grants, notes a remark and approves a bounty',
            ...proposal({
                __kind: 'Utility',
                value: {
                    __kind: 'batch_all',
                    calls: [
                        {__kind: 'System', value: {__kind: 'remark_with_event', remark: '0x6772616e7473'}},
                        {
                            __kind: 'Utility',
                            value: {
                                __kind: 'batch',
                                calls: [
                                    {__kind: 'Treasury', value: {__kind: 'spend_local', amount: numn(12_000), beneficiary: {__kind: 'Id', value: PEOPLE[3].id}}},
                                    {
                                        __kind: 'Utility',
                                        value: {
                                            __kind: 'force_batch',
                                            calls: [treasurySpend(numn(8_000), PEOPLE[3].id, HEAD + 9 * 8640), {__kind: 'Bounties', value: {__kind: 'approve_bounty', bountyId: 7}}],
                                        },
                                    },
                                ],
                            },
                        },
                        {__kind: 'Scheduler', value: {__kind: 'schedule_after', after: 100, maybePeriodic: null, priority: 63, call: {__kind: 'System', value: {__kind: 'remark', remark: '0x'}}}},
                    ],
                },
            }),
        },
        'call'
    ),
    async ({canvasElement}) => {
        const panelEl = tabPanel(canvasElement, 'Referendum')
        const panel = within(panelEl)
        const triggers = [...panelEl.querySelectorAll<HTMLElement>('[data-slot=collapsible-trigger]')]
        expect(triggers.map(t => t.textContent)).toEqual([
            'Utility.batch_all',
            'System.remark_with_event',
            'Utility.batch',
            'Treasury.spend_local',
            'Utility.force_batch',
            'Treasury.spend',
            'Bounties.approve_bounty',
            'Scheduler.schedule_after',
        ])
        expect(panel.getAllByRole('button', {expanded: true})).toHaveLength(1)
        expect(panel.getAllByRole('button', {expanded: false})).toHaveLength(7)
        await expect(panel.getByText('3 calls')).toBeVisible()

        const remark = panel.getByRole('button', {name: 'System.remark_with_event'})
        await userEvent.click(remark)
        await expect(remark).toHaveAttribute('aria-expanded', 'true')
        await expect(panel.getByText('grants')).toBeVisible()

        const rootCall = within(panelEl.querySelector<HTMLElement>('[data-slot=collapsible]')!)
        await userEvent.click(rootCall.getByRole('tab', {name: 'JSON'}))
        await expect(rootCall.getByText(/"remark_with_event"/)).toBeVisible()
        await userEvent.click(rootCall.getByRole('tab', {name: 'Table'}))
        await expect(rootCall.getByText('3 calls')).toBeVisible()
    }
)

const UPGRADE_CODE = `0x52bc5376${'ab'.repeat(20000)}cdef0123`
const UPGRADE_HASH = blake2_256(hexToBytes(UPGRADE_CODE.slice(2)))
const UPGRADE_SUMMARY = '0x52bc5376…cdef0123 (20,008 bytes)'

export const RuntimeUpgrade = withPlay(
    story(
        {
            ...curated(8),
            id: '16',
            index: 16,
            title: 'Runtime v10100',
            proposalPallet: 'Prime',
            proposalMethod: 'upgrade',
            proposalCalls: [{pallet: 'Prime', method: 'upgrade', address: [], args: {code: UPGRADE_CODE}}],
            proposalPayouts: null,
            proposalAmount: null,
            proposalBeneficiary: null,
        },
        'call'
    ),
    async ({canvasElement}) => {
        const panel = within(tabPanel(canvasElement, 'Referendum'))
        await expect(within(canvasElement).getByText('Upgrade runtime')).toBeVisible()
        await expect(panel.getByText(UPGRADE_SUMMARY)).toBeVisible()
        await expect(panel.getByRole('link', {name: 'download'})).toHaveAttribute('href', `/api/bytes?referendum=16&hash=${UPGRADE_HASH}`)
        await expect(canvasElement.textContent).not.toContain('abababab')

        await userEvent.click(panel.getByRole('tab', {name: 'JSON'}))
        await expect(panel.getByText(/"code": "0x52bc5376…cdef0123 \(20,008 bytes\)"/)).toBeVisible()
        await expect(canvasElement.textContent).not.toContain('abababab')
        await userEvent.click(panel.getByRole('tab', {name: 'Table'}))
        await expect(panel.getByRole('link', {name: 'download'})).toBeVisible()
    }
)

const unknownSpecRef = curated(0)
export const UnknownRuntimeSpec = withPlay(
    story(unknownSpecRef, 'call', {
        blocks: (args: {where?: {height_eq?: number}}) => (args.where?.height_eq === unknownSpecRef.submittedAt ? [] : data.blocks(args)),
    }),
    async ({canvasElement}) => {
        const panel = within(tabPanel(canvasElement, 'Referendum'))
        await expect(panel.getByRole('button', {name: 'Treasury.spend', expanded: true})).toBeVisible()
        await expect(panel.queryByRole('tab', {name: 'Table'})).toBeNull()
        await expect(panel.queryByRole('tab', {name: 'JSON'})).toBeNull()
        await expect(panel.getByText(/"amount"/)).toBeVisible()
    }
)

export const Unreadable = withPlay(
    story(
        {
            ...curated(8),
            id: '15',
            index: 15,
            title: 'Proposal whose preimage was never noted',
            proposalPallet: null,
            proposalMethod: null,
            proposalCalls: null,
            proposalPayouts: null,
            proposalAmount: null,
            proposalBeneficiary: null,
        },
        'call'
    ),
    async ({canvasElement}) => {
        const panel = within(tabPanel(canvasElement, 'Referendum'))
        await expect(panel.getByText('Nothing here reads back as a call')).toBeVisible()
        await expect(panel.queryByRole('button')).toBeNull()
    }
)
