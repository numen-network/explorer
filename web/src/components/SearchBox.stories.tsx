import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {parseAsString, useQueryState} from 'nuqs'
import {expect, waitFor} from 'storybook/test'
import {expectFits} from '../../.storybook/fit'
import {urlUpdates} from '../../.storybook/url'
import SearchBox, {PAUSE_MS} from './SearchBox'

const meta = {title: 'Components/SearchBox'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const RESETS = ['group'] as const

export const TypingAndImmediateClear: Story = {
    parameters: {searchParams: {tab: 'votes', group: 'nay', page: '2', size: '50'}},
    render: () => <SearchBox placeholder="Search address or identity" resets={RESETS} className="max-w-sm" />,
    play: async ({canvas, canvasElement, userEvent}) => {
        expectFits(canvasElement.querySelector('[data-slot=input-group]')!)
        const input = canvas.getByPlaceholderText('Search address or identity')
        expect(input).toHaveValue('')

        await userEvent.type(input, 'Orbit')
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(1))
        expect(urlUpdates.mock.lastCall![0].queryString).toBe('?tab=votes&q=Orbit')
        expect(urlUpdates.mock.lastCall![0].options).toMatchObject({history: 'push', shallow: false, scroll: false})

        // clearing flushes without waiting for the full debounce pause
        await userEvent.clear(input)
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(2), {timeout: PAUSE_MS - 50})
        expect(urlUpdates.mock.lastCall![0].queryString).toBe('?tab=votes')
    },
}

function UrlSyncFixture() {
    const [, setQ] = useQueryState('q', parseAsString.withDefault(''))
    return (
        <div className="max-w-sm space-y-3">
            <SearchBox />
            <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void setQ('Nova')} className="rounded-md border px-2.5 py-1 text-xs">
                    Navigate to Nova
                </button>
                <button type="button" onClick={() => void setQ(null)} className="rounded-md border px-2.5 py-1 text-xs">
                    Navigate to empty
                </button>
            </div>
        </div>
    )
}

// external url changes sync the input and cancel any pending debounced write
export const ExternalUrlSync: Story = {
    parameters: {searchParams: {q: 'Polaris'}},
    render: () => <UrlSyncFixture />,
    play: async ({canvas, canvasElement, userEvent}) => {
        expectFits(canvasElement.querySelector('[data-slot=input-group]')!)
        const input = canvas.getByPlaceholderText('Search address or identity')
        expect(input).toHaveValue('Polaris')

        await userEvent.type(input, 'Draft')
        await userEvent.click(canvas.getByRole('button', {name: 'Navigate to Nova'}))
        await expect(input).toHaveValue('Nova')

        // wait past PAUSE_MS to ensure the cancelled draft never overwrites the url
        await new Promise(resolve => setTimeout(resolve, PAUSE_MS + 80))
        expect(input).toHaveValue('Nova')
        expect(urlUpdates.mock.lastCall![0].queryString).toBe('?q=Nova')

        await userEvent.click(canvas.getByRole('button', {name: 'Navigate to empty'}))
        await expect(input).toHaveValue('')
    },
}
