import type {Decorator, Meta, StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, userEvent, waitFor, within} from 'storybook/test'
import {WellKnownProvider} from '@/components/wellKnown'
import {chainInfo} from '../../../mock/fixtures.js'
import {filterOptions} from '../../.storybook/fit'
import TokenSelect from './TokenSelect'

const icons: Decorator = Story => (
    <WellKnownProvider treasury="" prime="" evmChainId={chainInfo.evmChainId}>
        <Story />
    </WellKnownProvider>
)

const meta = {title: 'Pages/Account/Transfers | Counterparties', decorators: [icons]} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const WTMR = '0xa1795b3c6f74866c7def1df390f9e2e403dca2e9'
const ORB = '0xe1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1'
const NAMELESS = '0xe2e2e2e2e2e2e2e2e2e2e2e2e2e2e2e2e2e2e2e2'

// a listed token with an icon, one with a symbol but no icon, and one that answered no symbol
const TOKENS = [
    {id: WTMR, symbol: 'WTMR', decimals: 18},
    {id: ORB, symbol: 'ORB', decimals: 6},
    {id: NAMELESS, symbol: null, decimals: null},
]

const href = (id: string) => `/account/x?tab=counterparties&token=${id}`

// whether each option in the open list wears an icon
async function optionIcons(root: HTMLElement) {
    await userEvent.click(within(root).getByRole('combobox', {name: 'Token'}))
    const icons = within(await within(document.body).findByRole('listbox'))
        .getAllByRole('option')
        .map(o => o.querySelector('img') != null)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull())
    return icons
}

export const SelectStates: Story = {
    render: () => (
        <div className="divide-y">
            <section data-case="native-selected" className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="text-xs text-muted-foreground">Native selected</div>
                <TokenSelect tokens={TOKENS} native="NUMN" value="" href={href} />
            </section>
            <section data-case="token-selected" className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="text-xs text-muted-foreground">Native present with token selected</div>
                <TokenSelect tokens={TOKENS} native="NUMN" value={WTMR} href={href} />
            </section>
            <section data-case="tokens-only" className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="text-xs text-muted-foreground">Tokens only with nameless token selected</div>
                <TokenSelect tokens={TOKENS} value={NAMELESS} href={href} />
            </section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const box = (name: string) => canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!

        const nativeBox = box('native-selected')
        const nativeTrigger = within(nativeBox).getByRole('combobox', {name: 'Token'})
        expect(nativeTrigger).toHaveTextContent(/^NUMN$/)
        expect(nativeTrigger.querySelector('img')).not.toBeNull()
        expect(await filterOptions(nativeBox, 'Token')).toEqual(['[NUMN]', 'WTMR 0xa179…a2e9', 'ORB 0xe1e1…e1e1', '0xe2e2…e2e2'])
        expect(await optionIcons(nativeBox)).toEqual([true, true, false, false])

        const tokenBox = box('token-selected')
        const tokenTrigger = within(tokenBox).getByRole('combobox', {name: 'Token'})
        expect(tokenTrigger).toHaveTextContent(/^WTMR0xa179…a2e9$/)
        expect(tokenTrigger.querySelector('img')).not.toBeNull()
        expect(await filterOptions(tokenBox, 'Token')).toEqual(['NUMN', '[WTMR 0xa179…a2e9]', 'ORB 0xe1e1…e1e1', '0xe2e2…e2e2'])
        await userEvent.click(tokenTrigger)
        const list = await within(document.body).findByRole('listbox')
        await userEvent.click(within(list).getByRole('option', {name: /ORB/}))
        await waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull())
        expect(getRouter().push).toHaveBeenCalledWith(href(ORB), {scroll: false})

        const onlyBox = box('tokens-only')
        const onlyTrigger = within(onlyBox).getByRole('combobox', {name: 'Token'})
        expect(onlyTrigger).toHaveTextContent(/^0xe2e2…e2e2$/)
        expect(onlyTrigger.querySelector('img')).toBeNull()
        expect(await filterOptions(onlyBox, 'Token')).toEqual(['WTMR 0xa179…a2e9', 'ORB 0xe1e1…e1e1', '[0xe2e2…e2e2]'])
    },
}
