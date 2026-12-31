import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {at, chainInfo, HEAD, numn, paged, squidId} from '../../../../../mock/fixtures.js'
import {SUBJECT, validatorRow} from '../../../../../mock/fixtures/accounts.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {build, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Account/Validator | Rewards', ...pageMeta(AccountPage), decorators: [wellKnown]}

function rewards(count: number) {
    const rows = Array.from({length: count}, (_, i) => {
        const height = HEAD - 40 - i * 60
        return {id: squidId(height, 3), amount: numn(240.72), session: {index: 16_665 - i}, event: {indexInBlock: 3, block: {height, timestamp: at(height)}}}
    })
    const validator = validatorRow({votingWeight: '200000', paidWeight: '0', bondedAmount: '0', lockExpiry: null, lockedAmount: '0', offlineSessionCount: 0, rewards: numn(count * 240.72)})
    return pageStory({
        ...build({validator, specVersion: 10400}),
        chainInfos: [{...chainInfo, totalBondedEscrow: '0', burnUntil: 0}],
        sessions: [{index: 16_666, totalVotingWeight: '800000', totalPaidWeight: '600000'}],
        validatorDays: count ? [{day: at(HEAD).slice(0, 10), rewards: numn(count * 240.72)}] : [],
        validatorPayouts: paged(rows),
        validatorPayoutsConnection: {totalCount: count},
    }, {params: {id: SUBJECT}, searchParams: {tab: 'validator-rewards'}})
}

export const Empty: StoryObj = {
    ...rewards(0),
    play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

export const One: StoryObj = {
    ...rewards(1),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.textContent).toContain('Voting weight')
        expect(canvasElement.textContent).toContain('25.00%')
        expect(canvasElement.textContent).toContain('Daily rewards')
        expect(columnTexts(canvasElement, 'Session')).toEqual(['#16,665'])
        expect(columnTexts(canvasElement, 'Reward')).toEqual(['240.72 NUMN'])
        expect(columnTexts(canvasElement, 'Paid in block')).toEqual(['#999,960'])
        expect(canvasElement.querySelector('tbody a[href="/event/999960-3"]')).not.toBeNull()
    }),
}

export const Many: StoryObj = {
    ...rewards(45),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
    }),
}
