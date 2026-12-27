import type {StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, fireEvent, screen, userEvent, waitFor, within} from 'storybook/test'
import {loadedSpecVersions} from '@/lib/runtime'
import {DECODE_TOO_LARGE_ERROR, MAX_DECODE_HEX_BYTES, type DecodeRequest} from '@/lib/toolsDecode'
import {decodeHexPayload} from '@/lib/toolsDecodeServer'
import {all, cardsFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import ToolsPage from './page'
import {
    EVM_VEC,
    sampleBareExtrinsicHex,
    sampleBatchCallHex,
    sampleEvmSignedExtrinsicHex,
    sampleLargeBareExtrinsicHex,
    sampleRawSignerExtrinsicHex,
    sampleSignedExtrinsicHex,
    toolsStory,
} from './page.stories.helpers'

export default {title: 'Pages/Tools/Decode', ...pageMeta(ToolsPage)}

const LATEST_SPEC = Math.max(...loadedSpecVersions())
const SIGNED_HEX = sampleSignedExtrinsicHex(10200)
const EVM_SIGNED_HEX = sampleEvmSignedExtrinsicHex()
const RAW_SIGNER_HEX = sampleRawSignerExtrinsicHex()
const BARE_HEX = sampleBareExtrinsicHex()
const LARGE_BARE_HEX = sampleLargeBareExtrinsicHex()
const BATCH_CALL_HEX = sampleBatchCallHex()

const detailRow = (card: HTMLElement, label: string) =>
    [...card.children].find(row => row.firstElementChild?.textContent === label) as HTMLElement

export const Empty: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode'}}),
    play: async ({canvas}) => {
        expect(canvas.getByRole('heading', {name: 'Decode Raw Extrinsic'})).toBeInTheDocument()
        expect(canvas.getByRole('button', {name: 'Decode'})).toBeDisabled()
        expect(canvas.getByRole('button', {name: 'Reset'})).toBeDisabled()
    },
}

export const SignedExtrinsic: StoryObj = {
    ...toolsStory({specVersion: LATEST_SPEC, searchParams: {tab: 'decode'}}),
    play: async ctx => {
        const {canvas} = ctx
        const input = canvas.getByPlaceholderText('Enter signed extrinsic or call data hex')
        const decode = canvas.getByRole('button', {name: 'Decode'})
        fireEvent.change(input, {target: {value: SIGNED_HEX}})
        await userEvent.click(decode)
        await waitFor(() => expect(canvas.getByText('Signed extrinsic · v4')).toBeInTheDocument())
        const transaction = within(canvas.getByText('Transaction').closest<HTMLElement>('[data-slot=card]')!)
        expect(transaction.getByText(`Spec ${LATEST_SPEC}`)).toBeInTheDocument()
        expect(canvas.getAllByText('System.remark').length).toBeGreaterThanOrEqual(2)
        expect(canvas.getByText('42')).toBeInTheDocument()
        expect(canvas.getByText('Mortal · period 64 · phase 16')).toBeInTheDocument()
        expect(canvas.getByText('Polaris Guild')).toBeInTheDocument()
        expect(canvas.getByText('Sr25519')).toBeInTheDocument()
        expect(canvas.getByText('hello')).toBeInTheDocument()
        await cardsFit(ctx)

        await userEvent.click(canvas.getByRole('combobox', {name: 'Runtime'}))
        await userEvent.click(await screen.findByRole('option', {name: 'Spec 10200'}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        await userEvent.click(decode)
        await waitFor(() => expect(transaction.getByText('Spec 10200')).toBeInTheDocument())
        expect(canvas.getAllByText('System.remark').length).toBeGreaterThanOrEqual(2)
        expect(canvas.getByText('42')).toBeInTheDocument()
    },
}

export const EvmSignerImmortal: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode', hex: EVM_SIGNED_HEX}}),
    play: all(cardsFit, async ({canvas}) => {
        const txCard = canvas.getByText('Transaction').closest<HTMLElement>('[data-slot=card]')!
        expect(within(txCard).getByText('Signed extrinsic · v4')).toBeInTheDocument()
        expect(within(txCard).getByText('Immortal')).toBeInTheDocument()
        expect(within(txCard).getByText('Enabled')).toBeInTheDocument()
        const sigCard = canvas.getByText('Signer').closest<HTMLElement>('[data-slot=card]')!
        expect(within(sigCard).getByText('Ecdsa')).toBeInTheDocument()
        expect(sigCard.querySelector(`a[href="/address/${EVM_VEC.address.toLowerCase()}"]`)).not.toBeNull()
    }),
}

const extraExtensionsHandler = http.post('/api/tools/decode', async ({request}) => {
    const body = (await request.json()) as DecodeRequest
    const result = await decodeHexPayload(body.hex ?? '', body.mode ?? 'auto', body.specVersion ?? null)
    if (result.ok && result.signature) {
        result.signature.extraExtensions = {chargeAssetTxPayment: {assetId: 1984, tip: '0'}}
    }
    return HttpResponse.json(result, {status: result.ok ? 200 : 400})
})

export const OtherSignerAndExtensions: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode'}, msw: [extraExtensionsHandler]}),
    play: async ctx => {
        const {canvas} = ctx
        const input = canvas.getByPlaceholderText('Enter signed extrinsic or call data hex')
        fireEvent.change(input, {target: {value: RAW_SIGNER_HEX}})
        await userEvent.click(canvas.getByRole('button', {name: 'Decode'}))
        await waitFor(() => expect(canvas.getByText('Signed extrinsic · v4')).toBeInTheDocument())
        const txCard = canvas.getByText('Transaction').closest<HTMLElement>('[data-slot=card]')!
        expect(within(txCard).getByText('Immortal')).toBeInTheDocument()
        const extPre = detailRow(txCard, 'Signed extensions').querySelector('pre')!
        expect(extPre).toHaveTextContent('chargeAssetTxPayment')
        expect(extPre).toHaveTextContent('1984')
        const sigCard = canvas.getByText('Signer').closest<HTMLElement>('[data-slot=card]')!
        expect(within(sigCard).getByText('Raw')).toBeInTheDocument()
        expect(within(sigCard).getByText('0xdeadbeef')).toBeInTheDocument()
        expect(within(sigCard).getByText('Ed25519')).toBeInTheDocument()
        await cardsFit(ctx)
    },
}

export const BareExtrinsic: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode', hex: BARE_HEX}}),
    play: all(cardsFit, async ({canvas}) => {
        expect(canvas.getByText('Bare extrinsic · v4')).toBeInTheDocument()
        expect(canvas.getAllByText('System.remark').length).toBeGreaterThanOrEqual(2)
        expect(canvas.queryByText('Scheme')).not.toBeInTheDocument()
        const txCard = canvas.getByText('Transaction').closest<HTMLElement>('[data-slot=card]')!
        expect(within(detailRow(txCard, 'Encoded call data')).getByRole('button', {name: 'copy'})).toBeInTheDocument()
    }),
}

export const LargeEncodedCallTruncated: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode', hex: LARGE_BARE_HEX}}),
    play: all(cardsFit, async ({canvas}) => {
        const txCard = canvas.getByText('Transaction').closest<HTMLElement>('[data-slot=card]')!
        const encodedRow = detailRow(txCard, 'Encoded call data')
        expect(encodedRow).toHaveTextContent('…')
        expect(encodedRow).toHaveTextContent('(4,204 bytes)')
        expect(within(encodedRow).queryByRole('button', {name: 'copy'})).toBeNull()
    }),
}

export const NestedBatchCallData: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode', hex: BATCH_CALL_HEX}}),
    play: all(cardsFit, async ({canvas}) => {
        expect(canvas.getByText('Transaction').parentElement).toHaveTextContent('Call data')
        expect(canvas.getAllByText('Utility.batch_all').length).toBeGreaterThanOrEqual(2)
        expect(canvas.getByText('System.remark')).toBeInTheDocument()
        expect(canvas.getByText('Balances.transfer_keep_alive')).toBeInTheDocument()
    }),
}

export const ModeAndRuntimeSelection: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode'}}),
    play: async ({canvas}) => {
        const input = canvas.getByPlaceholderText('Enter signed extrinsic or call data hex')
        const decodeBtn = canvas.getByRole('button', {name: 'Decode'})
        fireEvent.change(input, {target: {value: BATCH_CALL_HEX}})
        await userEvent.click(canvas.getByRole('tab', {name: 'Extrinsic'}))
        await userEvent.click(decodeBtn)
        await waitFor(() => expect(canvas.getByText('Decode Error')).toBeInTheDocument())

        await userEvent.click(canvas.getByRole('tab', {name: 'Call data'}))
        await userEvent.click(decodeBtn)
        await waitFor(() => expect(canvas.getByText('Transaction')).toBeInTheDocument())
        expect(canvas.queryByText('Decode Error')).not.toBeInTheDocument()
        expect(canvas.getByText('Transaction').parentElement).toHaveTextContent('Call data')
        expect(canvas.getAllByText('Utility.batch_all').length).toBeGreaterThanOrEqual(2)

        fireEvent.change(input, {target: {value: BARE_HEX}})
        await userEvent.click(decodeBtn)
        await waitFor(() => expect(canvas.getByText('Decode Error')).toBeInTheDocument())

        await userEvent.click(canvas.getByRole('tab', {name: 'Extrinsic'}))
        await userEvent.click(canvas.getByRole('combobox', {name: 'Runtime'}))
        await userEvent.click(await screen.findByRole('option', {name: 'Spec 10100'}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        await userEvent.click(decodeBtn)
        await waitFor(() => expect(canvas.getByText('Bare extrinsic · v4')).toBeInTheDocument())
        const txCard = canvas.getByText('Transaction').closest<HTMLElement>('[data-slot=card]')!
        expect(within(txCard).getByText('Spec 10100')).toBeInTheDocument()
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

// invalid hex in the URL shows only the inline validation error and skips the server decode error banner
export const UrlInvalidHex: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode', hex: '0x123'}}),
    play: all(cardsFit, async ({canvas}) => {
        const alerts = canvas.getAllByRole('alert')
        expect(alerts).toHaveLength(1)
        expect(alerts[0]).toHaveTextContent('The input characters can only be 0-9, a-f with an even length')
        expect(canvas.queryByText('Decode Error')).toBeNull()
        expect(canvas.getByRole('button', {name: 'Decode'})).toBeDisabled()
    }),
}

export const ExceedsMaxHexLimit: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode'}}),
    play: async ({canvas}) => {
        const input = canvas.getByPlaceholderText('Enter signed extrinsic or call data hex')
        const decodeBtn = canvas.getByRole('button', {name: 'Decode'})
        fireEvent.change(input, {target: {value: `0x${'aa'.repeat(MAX_DECODE_HEX_BYTES)}`}})
        expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
        expect(decodeBtn).toBeEnabled()
        fireEvent.change(input, {target: {value: `0x${'aa'.repeat(MAX_DECODE_HEX_BYTES + 1)}`}})
        expect(canvas.getByRole('alert')).toHaveTextContent(DECODE_TOO_LARGE_ERROR)
        expect(decodeBtn).toBeDisabled()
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

export const NetworkError: StoryObj = {
    ...toolsStory({
        searchParams: {tab: 'decode'},
        msw: [http.post('/api/tools/decode', () => HttpResponse.error())],
    }),
    play: async ({canvas}) => {
        const input = canvas.getByPlaceholderText('Enter signed extrinsic or call data hex')
        fireEvent.change(input, {target: {value: BARE_HEX}})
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
