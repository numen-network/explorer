import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import {ROWS, table} from './ExtrinsicsTable.stories.helpers'

const meta = {title: 'Pages/Block/Extrinsics'} satisfies Meta
export default meta

export const EveryShape: StoryObj = {
    ...table('block', ROWS),
    play: async ({canvas, userEvent}) => {
        const failed = canvas.getByText('Failed')
        failed.scrollIntoView({block: 'nearest', inline: 'nearest'})
        await userEvent.hover(failed)
        const tip = await screen.findByRole('tooltip')
        await expect(tip).toHaveTextContent('ConvictionVoting.NotVoter')
        await expect(tip).toHaveTextContent('The given account did not vote on the poll.')
    },
}
