import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {JUDGEMENT_TONE} from '@/components/account/shared'
import {accountTransfers, funds, reservedOf, VERDICTS} from '../../../../../mock/fixtures/accounts.js'
import {identity, numn} from '../../../../../mock/fixtures.js'
import {columnTexts} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, IDENTITY_DEPOSIT, FEE_PAID, named} from './page.stories.helpers'

export default {title: 'Pages/Account/Identity | Judgements', ...pageMeta(AccountPage), decorators: [wellKnown]}

// one seat per verdict, seat 3 retired with the only paid request holding a fee
export const EveryVerdict: StoryObj = {
    ...story(
        {
            account: named({...identity('Aurora Labs', {judgements: VERDICTS}), ...funds(numn(48_210.75), reservedOf(IDENTITY_DEPOSIT, FEE_PAID))}),
            transfers: accountTransfers(3),
        },
        {tab: 'judgements-received'},
    ),
    play: async ({canvasElement}) => {
        const registrars = columnTexts(canvasElement, 'Registrar')
        expect(registrars[0]).toBe('#0Polaris Guild')
        expect(registrars[3]).toBe('#3Retired')
        expect(columnTexts(canvasElement, 'Judgement')).toEqual(VERDICTS)
        const rows = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')]
        expect(rows.map(r => r.cells[1].querySelector('[data-slot=badge]')!.getAttribute('data-variant'))).toEqual(VERDICTS.map(v => JUDGEMENT_TONE[v]))
        expect(columnTexts(canvasElement, 'Reserved fee')).toEqual(VERDICTS.map(v => (v === 'FeePaid' ? '2.5 NUMN' : '—')))
    },
}
