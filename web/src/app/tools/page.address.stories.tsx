import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, fireEvent, screen, spyOn, userEvent, waitFor, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {columnTexts, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import {account} from '../../../../mock/fixtures.js'
import ToolsPage from './page'
import {ECDSA_VEC, EVM_VEC, REVIVE_PADDED_ID, SR25519_VEC, toolsStory} from './page.stories.helpers'

export default {title: 'Pages/Tools/Address', ...pageMeta(ToolsPage)}

const ALL_FORMATS_INPUT = [
    SR25519_VEC.ss58,
    SR25519_VEC.genericSs58,
    SR25519_VEC.accountId,
    ECDSA_VEC.publicKey,
    EVM_VEC.publicKey,
    EVM_VEC.address,
    REVIVE_PADDED_ID,
    'not-a-valid-address',
].join('\n')

export const Empty: StoryObj = {
    ...toolsStory(),
    play: async ({canvas}) => {
        expect(canvas.getByRole('heading', {name: 'Address Converter'})).toBeInTheDocument()
        expect(canvas.getByRole('button', {name: 'Convert'})).toBeDisabled()
        expect(canvas.getByRole('button', {name: 'Reset'})).toBeDisabled()
        expect(canvas.queryByText('Results')).not.toBeInTheDocument()
    },
}

export const SingleAddress: StoryObj = {
    ...toolsStory({searchParams: {tab: 'address', q: SR25519_VEC.ss58}}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('1 converted')).toBeInTheDocument()
        expect(canvas.getByRole('navigation', {name: 'pagination'})).toBeInTheDocument()
        expectPagersFit(canvasElement)
    },
}

export const EveryFormatRevive: StoryObj = {
    ...toolsStory({specVersion: 10200, searchParams: {tab: 'address', q: ALL_FORMATS_INPUT}}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('7 converted')).toBeInTheDocument()
        expect(canvas.getByText('1 invalid')).toBeInTheDocument()
        expect(canvas.getByText('SS58 · 14240')).toBeInTheDocument()
        expect(canvas.getByText('SS58 · 42')).toBeInTheDocument()
        expect(canvas.getAllByText('Account ID')).toHaveLength(2)
        expect(canvas.getByText('ECDSA Public Key')).toBeInTheDocument()
        expect(canvas.getByText('EVM Public Key')).toBeInTheDocument()
        expect(canvas.getByText('EVM Address')).toBeInTheDocument()
        expect(canvas.getByText('The address format is invalid')).toBeInTheDocument()
        expect(canvas.getAllByText('One-way')).toHaveLength(2)
        expect(canvas.getAllByText('Numen only').length).toBeGreaterThanOrEqual(4)
        expect(canvas.getAllByText('Fallback').length).toBeGreaterThanOrEqual(2)
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

export const EveryFormatFrontier: StoryObj = {
    ...toolsStory({
        specVersion: 10100,
        searchParams: {
            tab: 'address',
            q: [SR25519_VEC.ss58, SR25519_VEC.accountId, EVM_VEC.address, ECDSA_VEC.publicKey, EVM_VEC.publicKey].join('\n'),
        },
    }),
    play: async ({canvas}) => {
        expect(canvas.getByText('5 converted')).toBeInTheDocument()
        expect(canvas.getByText('SS58 · 14240')).toBeInTheDocument()
        expect(canvas.getByText('Account ID')).toBeInTheDocument()
        expect(canvas.getByText('EVM Address')).toBeInTheDocument()
        expect(canvas.getByText('ECDSA Public Key')).toBeInTheDocument()
        expect(canvas.getByText('EVM Public Key')).toBeInTheDocument()
        expect(canvas.getByText(/blake2_256\("evm:" \+ H160\)/)).toBeInTheDocument()
        expect(canvas.getAllByText('One-way')).toHaveLength(4)
        expect(canvas.queryByText('Numen only')).not.toBeInTheDocument()
        expect(canvas.queryByText('Fallback')).not.toBeInTheDocument()
    },
}

export const FrontierSubstrateOnly: StoryObj = {
    ...toolsStory({specVersion: 10100, searchParams: {tab: 'address', q: `${SR25519_VEC.ss58}\n${SR25519_VEC.accountId}`}}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('2 converted')).toBeInTheDocument()
        expect(canvas.getByRole('button', {name: 'Copy Numen'})).toBeInTheDocument()
        expect(canvas.getByRole('button', {name: 'Copy Account ID'})).toBeInTheDocument()
        expect(canvas.queryByRole('button', {name: 'Copy EVM'})).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, /^EVM Address/)).toEqual(['—', '—'])
    },
}

const INVALID_24 = 'invalid-address-24-chars'
const INVALID_25 = 'invalid-address-25-chars!'

export const AllInvalid: StoryObj = {
    ...toolsStory({specVersion: 10200, searchParams: {tab: 'address', q: `${INVALID_24}\n${INVALID_25}`}}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('2 invalid')).toBeInTheDocument()
        expect(canvas.queryByText(/^\d+ converted$/)).not.toBeInTheDocument()
        expect(canvas.queryByRole('button', {name: /^Copy /})).not.toBeInTheDocument()
        expect(canvas.getByText(INVALID_24)).toBeInTheDocument()
        const truncated = canvas.getByText('invalid-address-25-c…')
        expect(truncated).toBeInTheDocument()
        truncated.scrollIntoView({inline: 'center', block: 'nearest'})
        await userEvent.hover(truncated)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(INVALID_25)
        await userEvent.unhover(truncated)
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

export const SwitchPrefix: StoryObj = {
    ...toolsStory({specVersion: 10200, searchParams: {tab: 'address', q: SR25519_VEC.ss58}}),
    play: async ({canvas}) => {
        await userEvent.click(canvas.getByRole('combobox', {name: 'SS58 prefix'}))
        await userEvent.click(await screen.findByRole('option', {name: 'Substrate (42)'}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        expect(canvas.getByRole('columnheader', {name: 'SS58 (42)'})).toBeInTheDocument()
        expect(canvas.getByRole('button', {name: 'Copy SS58 (42)'})).toBeInTheDocument()
        const expected = matchMedia('(width < 40rem)').matches ? shortAddr(SR25519_VEC.genericSs58) : SR25519_VEC.genericSs58
        expect(canvas.getByText(expected)).toBeVisible()
        await userEvent.click(canvas.getByRole('combobox', {name: 'SS58 prefix'}))
        await userEvent.click(await screen.findByRole('option', {name: 'Numen (14240)'}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        expect(canvas.queryByRole('columnheader', {name: 'SS58 (42)'})).not.toBeInTheDocument()
        expect(canvas.queryByRole('button', {name: 'Copy SS58 (42)'})).not.toBeInTheDocument()
        await userEvent.click(canvas.getByRole('combobox', {name: 'SS58 prefix'}))
        await userEvent.click(await screen.findByRole('option', {name: 'Substrate (42)'}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        expect(canvas.getByRole('columnheader', {name: 'SS58 (42)'})).toBeInTheDocument()
    },
}

export const AtBatchLimit: StoryObj = {
    ...toolsStory({specVersion: 10200}),
    play: async ({canvas, canvasElement}) => {
        const input = canvas.getByPlaceholderText(/Enter one or more SS58 addresses/)
        const exactMax = Array.from({length: 1_000}, () => SR25519_VEC.ss58).join('\n')
        fireEvent.change(input, {target: {value: exactMax}})
        await userEvent.click(canvas.getByRole('button', {name: 'Convert'}))
        expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
        expect(canvas.getByText('1,000 converted')).toBeInTheDocument()
        expect(canvasElement.querySelector('[data-slot=pagination] a[href*="page=50"]')).not.toBeNull()
        expectPagersFit(canvasElement)
    },
}

export const OverBatchLimit: StoryObj = {
    ...toolsStory({specVersion: 10200}),
    play: async ({canvas}) => {
        const input = canvas.getByPlaceholderText(/Enter one or more SS58 addresses/)
        const tooMany = Array.from({length: 1_001}, () => SR25519_VEC.ss58).join('\n')
        fireEvent.change(input, {target: {value: tooMany}})
        await userEvent.click(canvas.getByRole('button', {name: 'Convert'}))
        expect(canvas.getByRole('alert')).toHaveTextContent('A maximum of 1,000 pieces of data can be converted at a time')
    },
}

export const PaginatedBatch: StoryObj = {
    ...toolsStory({specVersion: 10200}),
    play: async ({canvas, canvasElement}) => {
        const input = canvas.getByPlaceholderText(/Enter one or more SS58 addresses/)
        const lines = Array.from({length: 25}, (_, i) => account(100 + i)).join('\n')
        fireEvent.change(input, {target: {value: lines}})
        await userEvent.click(canvas.getByRole('button', {name: 'Convert'}))
        expect(canvas.getByText('25 converted')).toBeInTheDocument()
        const rowsPage1 = within(canvas.getByRole('table')).getAllByRole('row')
        expect(rowsPage1).toHaveLength(21)
        await userEvent.click(canvas.getByRole('link', {name: 'last page, page 2'}))
        const rowsPage2 = within(canvas.getByRole('table')).getAllByRole('row')
        expect(rowsPage2).toHaveLength(6)
        expectPagersFit(canvasElement)
    },
}

export const CopyColumnAndReset: StoryObj = {
    ...toolsStory({specVersion: 10200, searchParams: {tab: 'address', q: `${SR25519_VEC.ss58}\n${EVM_VEC.address}`}}),
    play: async ({canvas}) => {
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        await userEvent.click(canvas.getByRole('button', {name: 'Copy Account ID'}))
        expect(write).toHaveBeenCalledWith(`${SR25519_VEC.accountId}\n${REVIVE_PADDED_ID}`)
        write.mockRestore()
        await userEvent.click(canvas.getByRole('button', {name: 'Reset'}))
        expect(canvas.queryByText('Results')).not.toBeInTheDocument()
        expect(canvas.getByRole('button', {name: 'Convert'})).toBeDisabled()
    },
}
