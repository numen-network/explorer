import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import {extrinsicPath} from '@/lib/format'
import type {ExtrinsicRow} from '@/lib/gql'
import {BUSY, ROWS, table} from './ExtrinsicsTable.stories.helpers'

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

export const ExpandedInBlock: StoryObj = {
    ...table('block', [BUSY.extrinsics[2] as ExtrinsicRow, BUSY.extrinsics[4] as ExtrinsicRow]),
    play: async ({canvas, userEvent}) => {
        const id = extrinsicPath((BUSY.extrinsics[2] as ExtrinsicRow).id)
        // clicking a link inside the row must not trigger row expansion
        const link = canvas.getByRole('link', {name: id})
        link.addEventListener('click', e => e.preventDefault(), {once: true})
        await userEvent.click(link)
        await expect(canvas.queryByText('Additional Information')).toBeNull()

        await userEvent.click(canvas.getAllByRole('button', {name: 'expand'})[0])
        await expect(await canvas.findByText('Additional Information')).toBeVisible()
        await expect(canvas.getByText('Transfers')).toBeVisible()
    },
}
