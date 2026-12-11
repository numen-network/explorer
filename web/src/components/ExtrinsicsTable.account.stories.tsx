import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import type {ExtrinsicRow} from '@/lib/gql'
import {person} from '../../../mock/fixtures.js'
import {BUSY, ROWS, table} from './ExtrinsicsTable.stories.helpers'

const meta = {title: 'Pages/Account/Extrinsics'} satisfies Meta
export default meta

// the tab lists what its account signed, so the unsigned rows stay out
export const EveryShape: StoryObj = {
    ...table('account', ROWS.filter(x => x.signer !== null).map(x => ({...x, signer: person(0)}))),
    play: async ({canvas, userEvent}) => {
        expect(canvas.getAllByRole('columnheader').map(h => h.textContent)).toEqual([
            '',
            'Extrinsic',
            'Block',
            expect.stringMatching(/^Age \| Date \((UTC|Local)\)$/),
            'Call',
            'Result',
        ])
        const failed = canvas.getByText('Failed')
        failed.scrollIntoView({block: 'nearest', inline: 'nearest'})
        await userEvent.hover(failed)
        const tip = await screen.findByRole('tooltip')
        await expect(tip).toHaveTextContent('ConvictionVoting.NotVoter')
        await expect(tip).toHaveTextContent('The given account did not vote on the poll.')
    },
}

export const ExpandedInAccount: StoryObj = {
    ...table('account', [{...(BUSY.extrinsics[2] as ExtrinsicRow), signer: person(0)}]),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
        await expect(await canvas.findByText('Resources Consumed & Fee')).toBeVisible()
        await expect(canvas.getByText(/to treasury/)).toBeVisible()
    },
}
