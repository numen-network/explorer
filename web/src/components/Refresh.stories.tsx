import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, mocked, spyOn, waitFor} from 'storybook/test'
import {BlockStatus, HeadsProvider} from './blockStatus'
import Refresh from './Refresh'

const meta = {title: 'Components/Refresh'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const HEIGHT = 1_000
const heads = (indexed: number, finalized: number) => ({best: indexed, finalized, indexed, indexedAt: null})

const polls = (...sequence: ReturnType<typeof heads>[]) => {
    spyOn(globalThis, 'fetch')
    mocked(globalThis.fetch).mockImplementation(async () => Response.json(sequence.length > 1 ? sequence.shift() : sequence[0]))
    return () => mocked(globalThis.fetch).mockRestore()
}

// one refresh per new block a poll finds, none for a poll that brings nothing new
export const FollowsNewBlocks: Story = {
    render: () => (
        <HeadsProvider heads={heads(HEIGHT, HEIGHT - 2)}>
            <Refresh ms={20} />
        </HeadsProvider>
    ),
    beforeEach: () => polls(heads(HEIGHT, HEIGHT - 2), heads(HEIGHT + 1, HEIGHT - 1), heads(HEIGHT + 1, HEIGHT - 1), heads(HEIGHT + 2, HEIGHT)),
    play: async () => {
        await waitFor(() => expect(getRouter().refresh).toHaveBeenCalledTimes(2))
        await new Promise(resolve => setTimeout(resolve, 100))
        await expect(getRouter().refresh).toHaveBeenCalledTimes(2)
    },
}

// a poll only asks for a refresh, the marks keep to the heads the page rendered with
export const MarksWaitForTheRefresh: Story = {
    render: () => (
        <HeadsProvider heads={heads(HEIGHT, HEIGHT - 2)}>
            <BlockStatus height={HEIGHT} />
            <Refresh ms={20} />
        </HeadsProvider>
    ),
    beforeEach: () => polls(heads(HEIGHT + 1, HEIGHT)),
    play: async ({canvas}) => {
        await waitFor(() => expect(getRouter().refresh).toHaveBeenCalled())
        await expect(canvas.getByRole('img')).toHaveAttribute('aria-label', 'Confirming')
    },
}

let errorAttempts = 0
let allowRecovery = false

// network rejections and non-ok responses are skipped without refreshing until a good poll arrives
export const RecoversAfterErrors: Story = {
    render: () => (
        <HeadsProvider heads={heads(HEIGHT, HEIGHT - 2)}>
            <Refresh ms={20} />
        </HeadsProvider>
    ),
    beforeEach: () => {
        errorAttempts = 0
        allowRecovery = false
        const spy = spyOn(globalThis, 'fetch').mockImplementation(async () => {
            errorAttempts += 1
            if (errorAttempts === 1) throw new TypeError('network down')
            if (!allowRecovery) return new Response(null, {status: 500})
            return Response.json(heads(HEIGHT + 1, HEIGHT - 1))
        })
        return () => spy.mockRestore()
    },
    play: async () => {
        await waitFor(() => expect(errorAttempts).toBeGreaterThanOrEqual(2))
        await new Promise(resolve => setTimeout(resolve, 50))
        await expect(getRouter().refresh).not.toHaveBeenCalled()
        allowRecovery = true
        await waitFor(() => expect(getRouter().refresh).toHaveBeenCalledTimes(1))
        await new Promise(resolve => setTimeout(resolve, 80))
        await expect(getRouter().refresh).toHaveBeenCalledTimes(1)
    },
}

let hiddenSpy: ReturnType<typeof spyOn> | null = null

// background tabs skip polling until the page becomes visible again
export const PausesWhileHidden: Story = {
    render: () => (
        <HeadsProvider heads={heads(HEIGHT, HEIGHT - 2)}>
            <Refresh ms={20} />
        </HeadsProvider>
    ),
    beforeEach: () => {
        hiddenSpy = spyOn(document, 'hidden', 'get').mockReturnValue(true)
        const fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(heads(HEIGHT + 1, HEIGHT - 1)))
        return () => {
            hiddenSpy?.mockRestore()
            hiddenSpy = null
            fetchSpy.mockRestore()
        }
    },
    play: async () => {
        await new Promise(resolve => setTimeout(resolve, 80))
        await expect(globalThis.fetch).not.toHaveBeenCalled()
        await expect(getRouter().refresh).not.toHaveBeenCalled()
        hiddenSpy!.mockReturnValue(false)
        await waitFor(() => expect(getRouter().refresh).toHaveBeenCalledTimes(1))
        await expect(globalThis.fetch).toHaveBeenCalledWith('/api/heads', {cache: 'no-store'})
    },
}
