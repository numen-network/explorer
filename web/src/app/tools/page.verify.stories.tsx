import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, fireEvent, userEvent, waitFor} from 'storybook/test'
import {expectFits} from '../../../.storybook/fit'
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

export const Sr25519Wrapped: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas, canvasElement}) => {
        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument())
        expect(canvas.getAllByText('sr25519').length).toBeGreaterThanOrEqual(2)
        expect(canvas.getByText('Wrapped (<Bytes>…</Bytes>)')).toBeInTheDocument()
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

export const Sr25519Raw: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, SR25519_VEC.accountId, VERIFY_MSG, SR25519_VEC.rawSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument())
        expect(canvas.getByText('Raw')).toBeInTheDocument()
    },
}

export const Ed25519Valid: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, ED25519_VEC.ss58, VERIFY_MSG, ED25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument())
        expect(canvas.getAllByText('ed25519').length).toBeGreaterThanOrEqual(2)
    },
}

export const EcdsaValid: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, ECDSA_VEC.ss58, VERIFY_MSG, ECDSA_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument())
        expect(canvas.getAllByText('ecdsa').length).toBeGreaterThanOrEqual(2)
    },
}

export const Eip191Valid: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, EVM_VEC.address.toLowerCase(), VERIFY_MSG, EVM_VEC.sig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument())
        expect(canvas.getAllByText('EIP-191').length).toBeGreaterThanOrEqual(2)
        expect(canvas.getByText('EIP-191 personal_sign')).toBeInTheDocument()
    },
}

export const Eip191LegacyRecoveryByte: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, EVM_VEC.address, VERIFY_MSG, EVM_VEC.legacySig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument())
    },
}

export const TamperedMessageFails: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, SR25519_VEC.ss58, `${VERIFY_MSG}!`, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Failed to verify message signature!')).toBeInTheDocument())
        expect(canvas.queryByText('Message format')).not.toBeInTheDocument()
    },
}

export const WrongEvmSignerShowsRecovered: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, EVM_VEC.otherAddress, VERIFY_MSG, EVM_VEC.sig)
        await waitFor(() => expect(canvas.getByText('Failed to verify message signature!')).toBeInTheDocument())
        expect(canvas.getByText('Recovered address')).toBeInTheDocument()
        expect(canvas.getByRole('link', {name: new RegExp(EVM_VEC.address.slice(0, 6), 'i')})).toBeInTheDocument()
    },
}

export const InvalidAddressFormat: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, 'not-an-address', VERIFY_MSG, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('The address format is invalid'))
    },
}

export const InvalidSignatureLength: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, EVM_VEC.address, VERIFY_MSG, `0x${'11'.repeat(64)}`)
        await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('An EVM signature must be 65 bytes (got 64)'))
    },
}

export const ResetClearsForm: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        await fillAndVerify(canvas, SR25519_VEC.ss58, VERIFY_MSG, SR25519_VEC.wrappedSig)
        await waitFor(() => expect(canvas.getByText('Message Signature Verified!')).toBeInTheDocument())
        await userEvent.click(canvas.getByRole('button', {name: 'Reset'}))
        expect(canvas.queryByText('Message Signature Verified!')).not.toBeInTheDocument()
        expect(canvas.getByLabelText('Address')).toHaveValue('')
        expect(canvas.getByRole('button', {name: 'Verify Signature'})).toBeDisabled()
    },
}
