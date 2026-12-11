import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, fn} from 'storybook/test'
import ErrorPage from './error'

const meta = {
    title: 'Pages/Error/Message',
    component: ErrorPage,
    args: {error: new Error('graphql http 502'), reset: fn()},
} satisfies Meta<typeof ErrorPage>
export default meta
type Story = StoryObj<typeof meta>

export const WithoutDigest: Story = {
    play: async ({args, canvas, userEvent}) => {
        const desc = canvas.getByText(/Data source unreachable or the query failed\./)
        await expect(desc).toHaveTextContent(/^Data source unreachable or the query failed\.$/)
        await expect(canvas.queryByText(/graphql http 502/)).toBeNull()
        await userEvent.click(canvas.getByRole('button', {name: 'Retry'}))
        await expect(args.reset).toHaveBeenCalledOnce()
    },
}

export const WithDigest: Story = {
    args: {error: Object.assign(new Error('graphql http 502'), {digest: '2718281828'})},
    play: async ({canvas}) => {
        const desc = canvas.getByText(/Data source unreachable or the query failed\./)
        await expect(desc).toHaveTextContent(/^Data source unreachable or the query failed\. · 2718281828$/)
        await expect(canvas.queryByText(/graphql http 502/)).toBeNull()
    },
}
