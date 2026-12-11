import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, fireEvent, userEvent, waitFor} from 'storybook/test'
import {cardsFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import ToolsPage from './page'
import {ECDSA_VEC, ED25519_VEC, EVM_VEC, SR25519_VEC, toolsStory, VERIFY_MSG} from './page.stories.helpers'

export default {title: 'Pages/Tools/Verify', ...pageMeta(ToolsPage)}

async function fillAndVerify(canvas: any, addr: string, msg: string, sig: string) {
    fireEvent.change(canvas.getByLabelText('Address'), {target: {value: addr}})
    fireEvent.change(canvas.getByLabelText('Message'), {target: {value: msg}})
    fireEvent.change(canvas.getByLabelText('Signature'), {target: {value: sig}})
    await userEvent.click(canvas.getByRole('button', {name: 'Verify Signature'}))
}

export const Empty: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        expect(canvas.getByRole('heading', {name: 'Verify Signature'})).toBeInTheDocument()
        expect(canvas.getByRole('button', {name: 'Verify Signature'})).toBeDisabled()
        expect(canvas.getByRole('button', {name: 'Reset'})).toBeDisabled()
    },
}

// cold @polkadot/util-crypto wasm init can exceed waitFor's 1s default under parallel browser workers
const WASM_WAIT = {timeout: 10_000}

export const Sr25519Wrapped: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ctx => {
        const {canvas} = ctx
        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument(), WASM_WAIT)
        expect(canvas.getAllByText('sr25519').length).toBeGreaterThanOrEqual(2)
        expect(canvas.getByText('Wrapped (<Bytes>…</Bytes>)')).toBeInTheDocument()
        await cardsFit(ctx)
    },
}

export const Sr25519Raw: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, SR25519_VEC.accountId, VERIFY_MSG, SR25519_VEC.rawSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument(), WASM_WAIT)
        expect(canvas.getByText('Raw')).toBeInTheDocument()
    },
}

export const Ed25519Valid: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, ED25519_VEC.ss58, VERIFY_MSG, ED25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument(), WASM_WAIT)
        expect(canvas.getAllByText('ed25519').length).toBeGreaterThanOrEqual(2)
    },
}

export const EcdsaValid: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, ECDSA_VEC.ss58, VERIFY_MSG, ECDSA_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument(), WASM_WAIT)
        expect(canvas.getAllByText('ecdsa').length).toBeGreaterThanOrEqual(2)
    },
}

// 65-byte prefixed sr25519/ed25519 and 66-byte prefixed ecdsa MultiSignatures strip their type byte for format detection
export const PrefixedMultiSignatures: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ctx => {
        const {canvas} = ctx
        const cases = [
            [SR25519_VEC.ss58, `0x01${SR25519_VEC.wrappedSig.slice(2)}`, 'sr25519'],
            [ED25519_VEC.ss58, `0x00${ED25519_VEC.wrappedSig.slice(2)}`, 'ed25519'],
            [ECDSA_VEC.ss58, `0x02${ECDSA_VEC.wrappedSig.slice(2)}`, 'ecdsa'],
        ] as const
        for (const [addr, sig, scheme] of cases) {
            await fillAndVerify(canvas, addr, VERIFY_MSG, sig)
            await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument(), WASM_WAIT)
            expect(canvas.getAllByText(scheme).length).toBeGreaterThanOrEqual(2)
            expect(canvas.getByText('Wrapped (<Bytes>…</Bytes>)')).toBeInTheDocument()
            await cardsFit(ctx)
            await userEvent.click(canvas.getByRole('button', {name: 'Reset'}))
            await waitFor(() => expect(canvas.queryByText('Message Signature Verified!')).not.toBeInTheDocument())
        }
    },
}

export const Eip191Valid: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ctx => {
        const {canvas, canvasElement} = ctx
        await fillAndVerify(canvas, EVM_VEC.address, VERIFY_MSG, EVM_VEC.legacySig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument())
        fireEvent.change(canvas.getByLabelText('Address'), {target: {value: EVM_VEC.address.toLowerCase()}})
        await waitFor(() => expect(canvas.queryByText('Message Signature Verified!')).not.toBeInTheDocument())
        await fillAndVerify(canvas, EVM_VEC.address.toLowerCase(), VERIFY_MSG, EVM_VEC.sig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument())
        expect(canvasElement.querySelector(`a[href="/address/${EVM_VEC.address}"]`)).not.toBeNull()
        expect(canvas.getAllByText('EIP-191').length).toBeGreaterThanOrEqual(2)
        expect(canvas.getByText('EIP-191 personal_sign')).toBeInTheDocument()
        await cardsFit(ctx)
    },
}

export const TamperedMessageFails: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ctx => {
        const {canvas} = ctx
        await fillAndVerify(canvas, SR25519_VEC.ss58, `${VERIFY_MSG}!`, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Failed to verify message signature!')).toBeInTheDocument(), WASM_WAIT)
        expect(canvas.getAllByText('Substrate')).toHaveLength(2)
        expect(canvas.queryByText('Message format')).not.toBeInTheDocument()
        await cardsFit(ctx)
    },
}

export const WrongEvmSignerShowsRecovered: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ctx => {
        const {canvas} = ctx
        await fillAndVerify(canvas, EVM_VEC.otherAddress, VERIFY_MSG, EVM_VEC.sig)
        await waitFor(() => expect(canvas.getByText('Failed to verify message signature!')).toBeInTheDocument())
        expect(canvas.getByText('Recovered address')).toBeInTheDocument()
        expect(canvas.getByRole('link', {name: new RegExp(EVM_VEC.address.slice(0, 6), 'i')})).toBeInTheDocument()
        await cardsFit(ctx)
    },
}

export const UnrecoverableEvmSignature: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ctx => {
        const {canvas} = ctx
        await fillAndVerify(canvas, EVM_VEC.address, VERIFY_MSG, `0x${'00'.repeat(65)}`)
        await waitFor(() => expect(canvas.getByText('Failed to verify message signature!')).toBeInTheDocument())
        expect(canvas.queryByText('Recovered address')).not.toBeInTheDocument()
        expect(canvas.getByText('EIP-191 personal_sign')).toBeInTheDocument()
        await cardsFit(ctx)
    },
}

export const InvalidAddressFormat: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, 'not-an-address', VERIFY_MSG, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('The address format is invalid'))
    },
}

export const InvalidSignatureFormat: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, 'not-hex')
        await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('Signature must be a 0x hex string with an even length'))
        fireEvent.change(canvas.getByLabelText('Signature'), {target: {value: '0x123'}})
        await waitFor(() => expect(canvas.queryByRole('alert')).not.toBeInTheDocument())
        await userEvent.click(canvas.getByRole('button', {name: 'Verify Signature'}))
        await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('Signature must be a 0x hex string with an even length'))
    },
}

export const InvalidSignatureLength: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, `0x${'11'.repeat(63)}`)
        await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('A Substrate signature must be 64, 65, or 66 bytes (got 63)'))
        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, `0x${'11'.repeat(67)}`)
        await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('A Substrate signature must be 64, 65, or 66 bytes (got 67)'))
        await fillAndVerify(canvas, EVM_VEC.address, VERIFY_MSG, `0x${'11'.repeat(64)}`)
        await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('An EVM signature must be 65 bytes (got 64)'))
    },
}

export const EditClearsResult: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument(), WASM_WAIT)

        fireEvent.change(canvas.getByLabelText('Message'), {target: {value: `${VERIFY_MSG}!`}})
        await waitFor(() => expect(canvas.queryByText('Message Signature Verified!')).not.toBeInTheDocument())

        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument(), WASM_WAIT)
        fireEvent.change(canvas.getByLabelText('Address'), {target: {value: ED25519_VEC.ss58}})
        await waitFor(() => expect(canvas.queryByText('Message Signature Verified!')).not.toBeInTheDocument())

        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument(), WASM_WAIT)
        fireEvent.change(canvas.getByLabelText('Signature'), {target: {value: SR25519_VEC.rawSig}})
        await waitFor(() => expect(canvas.queryByText('Message Signature Verified!')).not.toBeInTheDocument())
    },
}

export const ResetClearsForm: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument(), WASM_WAIT)
        await userEvent.click(canvas.getByRole('button', {name: 'Reset'}))
        expect(canvas.queryByText('Message Signature Verified!')).not.toBeInTheDocument()
        expect(canvas.getByLabelText('Address')).toHaveValue('')
        expect(canvas.getByRole('button', {name: 'Verify Signature'})).toBeDisabled()
    },
}
