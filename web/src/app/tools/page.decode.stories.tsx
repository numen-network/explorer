import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, fireEvent, userEvent, waitFor} from 'storybook/test'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import ToolsPage from './page'
import {sampleBareExtrinsicHex, sampleBatchCallHex, sampleSignedExtrinsicHex, toolsStory} from './page.stories.helpers'

export default {title: 'Pages/Tools/Decode', ...pageMeta(ToolsPage)}

const SIGNED_HEX = sampleSignedExtrinsicHex()
const BARE_HEX = sampleBareExtrinsicHex()
const BATCH_CALL_HEX = sampleBatchCallHex()

export const Empty: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode'}}),
    play: async ({canvas}) => {
        expect(canvas.getByRole('heading', {name: 'Decode Raw Extrinsic'})).toBeInTheDocument()
        expect(canvas.getByRole('button', {name: 'Decode'})).toBeDisabled()
        expect(canvas.getByRole('button', {name: 'Reset'})).toBeDisabled()
    },
}

export const SignedExtrinsic: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode'}}),
    play: async ({canvas, canvasElement}) => {
        const input = canvas.getByPlaceholderText('Enter signed extrinsic or call data hex')
        fireEvent.change(input, {target: {value: SIGNED_HEX}})
        await userEvent.click(canvas.getByRole('button', {name: 'Decode'}))
        await waitFor(() => expect(canvas.getByText('Signed extrinsic · v4')).toBeInTheDocument())
        expect(canvas.getByText('Spec 10200')).toBeInTheDocument()
        expect(canvas.getAllByText('System.remark').length).toBeGreaterThanOrEqual(2)
        expect(canvas.getByText('42')).toBeInTheDocument()
        expect(canvas.getByText('Mortal · period 64 · phase 16')).toBeInTheDocument()
        expect(canvas.getByText('Polaris Guild')).toBeInTheDocument()
        expect(canvas.getByText('Sr25519')).toBeInTheDocument()
        expect(canvas.getByText('hello')).toBeInTheDocument()
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

export const BareExtrinsic: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode', hex: BARE_HEX}}),
    play: async ({canvas}) => {
        expect(canvas.getByText('Bare extrinsic · v4')).toBeInTheDocument()
        expect(canvas.getAllByText('System.remark').length).toBeGreaterThanOrEqual(2)
        expect(canvas.queryByText('Scheme')).not.toBeInTheDocument()
    },
}

export const NestedBatchCallData: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode', hex: BATCH_CALL_HEX}}),
    play: async ({canvas}) => {
        expect(canvas.getByText('Transaction').parentElement).toHaveTextContent('Call data')
        expect(canvas.getAllByText('Utility.batch_all').length).toBeGreaterThanOrEqual(2)
        expect(canvas.getByText('System.remark')).toBeInTheDocument()
        expect(canvas.getByText('Balances.transfer_keep_alive')).toBeInTheDocument()
    },
}

export const InvalidHexFormat: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode'}}),
    play: async ({canvas}) => {
        const input = canvas.getByPlaceholderText('Enter signed extrinsic or call data hex')
        fireEvent.change(input, {target: {value: '0x123'}})
        expect(canvas.getByRole('alert')).toHaveTextContent('The input characters can only be 0-9, a-f with an even length')
        expect(canvas.getByRole('button', {name: 'Decode'})).toBeDisabled()
    },
}

export const TrailingBytesRejected: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode'}}),
    play: async ({canvas}) => {
        const input = canvas.getByPlaceholderText('Enter signed extrinsic or call data hex')
        fireEvent.change(input, {target: {value: `${SIGNED_HEX}deadbeef`}})
        await userEvent.click(canvas.getByRole('button', {name: 'Decode'}))
        await waitFor(() => expect(canvas.getByText('Decode Error')).toBeInTheDocument())
    },
}

export const ResetClearsResult: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode', hex: BARE_HEX}}),
    play: async ({canvas}) => {
        expect(canvas.getByText('Bare extrinsic · v4')).toBeInTheDocument()
        await userEvent.click(canvas.getByRole('button', {name: 'Reset'}))
        expect(canvas.queryByText('Bare extrinsic · v4')).not.toBeInTheDocument()
        expect(canvas.getByRole('button', {name: 'Decode'})).toBeDisabled()
    },
}
