import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {NuqsTestingAdapter} from 'nuqs/adapters/testing'
import {expect, waitFor, within} from 'storybook/test'
import {evmAddress} from '../../../mock/fixtures/evm.js'
import {urlUpdates} from '../../.storybook/url'
import HolderSearchInput from './HolderSearchInput'

const meta = {title: 'Components/HolderSearchInput'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const SAMPLE_ADDR = evmAddress(41)
const MIXED_CASE_ADDR = `0x${SAMPLE_ADDR.slice(2).toUpperCase()}`
const lastUpdate = () => urlUpdates.mock.lastCall![0]

export const AllStates: Story = {
    render: () => (
        <div className="flex flex-col gap-5">
            <NuqsTestingAdapter hasMemory>
                <HolderSearchInput placeholder="Search Address" />
            </NuqsTestingAdapter>
            <NuqsTestingAdapter hasMemory>
                <HolderSearchInput placeholder="Search by Token Holder" />
            </NuqsTestingAdapter>
            <NuqsTestingAdapter hasMemory searchParams={{q: SAMPLE_ADDR}}>
                <HolderSearchInput placeholder="Search Address" />
            </NuqsTestingAdapter>
            <NuqsTestingAdapter hasMemory searchParams={{q: '0xdeadbeef'}}>
                <HolderSearchInput placeholder="Search Address" />
            </NuqsTestingAdapter>
        </div>
    ),
    play: async ({canvas}) => {
        const inputs = canvas.getAllByRole('textbox')
        expect(inputs).toHaveLength(4)
        await expect(inputs[0]).toHaveAttribute('placeholder', 'Search Address')
        await expect(inputs[1]).toHaveAttribute('placeholder', 'Search by Token Holder')
        await expect(inputs[2]).toHaveValue(SAMPLE_ADDR)
        await expect(inputs[3]).toHaveValue('0xdeadbeef')
        await expect(inputs[3]).toHaveAttribute('aria-invalid', 'true')
        await expect(canvas.getByRole('alert')).toHaveTextContent('Please enter a valid address.')
    },
}

export const SubmitAndClear: Story = {
    parameters: {searchParams: {tab: 'holders', page: '3', size: '50'}},
    render: () => (
        <div className="flex flex-col gap-3">
            <HolderSearchInput placeholder="Search Address" />
            <button type="button" className="self-start text-xs text-muted-foreground">
                Blur target
            </button>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const input = canvas.getByRole('textbox', {name: 'Search Address'})
        const wrap = input.closest('[data-slot=input-group]')! as HTMLElement

        // invalid input shows inline error on Enter without pushing a URL update
        await userEvent.type(input, '0xdeadbeef{Enter}')
        await expect(input).toHaveAttribute('aria-invalid', 'true')
        await expect(canvas.getByRole('alert')).toHaveTextContent('Please enter a valid address.')
        expect(urlUpdates).not.toHaveBeenCalled()

        // typing clears the error, blurring while still invalid brings it back
        await userEvent.type(input, '1')
        expect(canvas.queryByRole('alert')).toBeNull()
        await userEvent.click(canvas.getByRole('button', {name: 'Blur target'}))
        await expect(canvas.getByRole('alert')).toHaveTextContent('Please enter a valid address.')

        // clicking Clear on an unsubmitted invalid draft emits no URL update and avoids blur error
        await userEvent.click(input)
        await userEvent.type(input, '2')
        expect(canvas.queryByRole('alert')).toBeNull()
        await userEvent.click(within(wrap).getByRole('button', {name: 'Clear address'}))
        await expect(input).toHaveValue('')
        expect(canvas.queryByRole('alert')).toBeNull()
        expect(urlUpdates).not.toHaveBeenCalled()

        // submitting whitespace while q is empty clears text without error or URL update
        await userEvent.type(input, '   {Enter}')
        await expect(input).toHaveValue('')
        expect(canvas.queryByRole('alert')).toBeNull()
        expect(urlUpdates).not.toHaveBeenCalled()

        // valid checksummed address with surrounding whitespace normalizes and resets page/size
        await userEvent.type(input, `  ${MIXED_CASE_ADDR}  `)
        await userEvent.click(canvas.getByRole('button', {name: 'Submit address'}))
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(1))
        expect(lastUpdate().queryString).toBe(`?tab=holders&q=${SAMPLE_ADDR}`)
        expect(lastUpdate().options).toMatchObject({shallow: false, history: 'push', scroll: false})
        await expect(input).toHaveValue(SAMPLE_ADDR)
        expect(canvas.queryByRole('alert')).toBeNull()

        // clear button removes q and returns to the full holder list
        await userEvent.click(within(wrap).getByRole('button', {name: 'Clear address'}))
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(2))
        expect(lastUpdate().queryString).toBe('?tab=holders')
        await expect(input).toHaveValue('')

        // erasing the input text while q is active auto-clears the URL without clicking Clear
        await userEvent.type(input, `${SAMPLE_ADDR}{Enter}`)
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(3))
        expect(lastUpdate().queryString).toBe(`?tab=holders&q=${SAMPLE_ADDR}`)
        await userEvent.clear(input)
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(4))
        expect(lastUpdate().queryString).toBe('?tab=holders')
        await expect(input).toHaveValue('')
    },
}
