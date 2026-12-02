import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import type {ExtrinsicRow} from '@/lib/gql'
import {person} from '../../../mock/fixtures.js'
import {BUSY, ROWS, table} from './ExtrinsicsTable.stories.helpers'

const meta = {title: 'Pages/Account/Extrinsics'} satisfies Meta
export default meta

// the tab lists what its account signed, so the unsigned rows stay out
export const EveryShape = table('account', ROWS.filter(x => x.signer !== null).map(x => ({...x, signer: person(0)})))

export const ExpandedInAccount: StoryObj = {
    ...table('account', [{...(BUSY.extrinsics[2] as ExtrinsicRow), signer: person(0)}]),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
        await expect(await canvas.findByText('Resources Consumed & Fee')).toBeVisible()
        await expect(canvas.getByText(/to treasury/)).toBeVisible()
    },
}
