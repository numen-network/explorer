import type {Decorator, Meta, StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, userEvent, waitFor, within} from 'storybook/test'
import {WellKnownProvider} from '@/components/wellKnown'
import {chainInfo} from '../../../mock/fixtures.js'
import {expectFits, expectInContentBox, filterOptions} from '../../.storybook/fit'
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
const LONG_TOKEN = '0xe3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3'
const LONG_SYMBOL = 'VERYLONGEVMTOKENSYMBOLFORTESTING'

// a listed token with an icon, one with a symbol but no icon, and one that answered no symbol
const TOKENS = [
    {id: WTMR, symbol: 'WTMR', decimals: 18},
    {id: ORB, symbol: 'ORB', decimals: 6},
    {id: NAMELESS, symbol: null, decimals: null},
]

const LONG_TOKENS = [...TOKENS, {id: LONG_TOKEN, symbol: LONG_SYMBOL, decimals: 18}]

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
            <section data-case="native-only" className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="text-xs text-muted-foreground">Native only with empty token list</div>
                <TokenSelect tokens={[]} native="NUMN" value="" href={href} />
            </section>
            <section data-case="long-symbol" className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="text-xs text-muted-foreground">Long token symbol selected</div>
                <TokenSelect tokens={LONG_TOKENS} native="NUMN" value={LONG_TOKEN} href={href} />
            </section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const box = (name: string) => canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
        expectFits(...canvasElement.querySelectorAll('section'))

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

        const nativeOnlyBox = box('native-only')
        const nativeOnlyTrigger = within(nativeOnlyBox).getByRole('combobox', {name: 'Token'})
        expect(nativeOnlyTrigger).toHaveTextContent(/^NUMN$/)
        expect(nativeOnlyTrigger.querySelector('img')).not.toBeNull()
        expect(await filterOptions(nativeOnlyBox, 'Token')).toEqual(['[NUMN]'])
        expect(await optionIcons(nativeOnlyBox)).toEqual([true])

        const longBox = box('long-symbol')
        const longTrigger = within(longBox).getByRole('combobox', {name: 'Token'})
        expectInContentBox(longTrigger.parentElement!, longTrigger)
        await userEvent.click(longTrigger)
        const longList = await within(document.body).findByRole('listbox')
        const popup = longList.closest<HTMLElement>('[data-slot=select-content]')!
        expectFits(popup, longList)
        expect(popup.getBoundingClientRect().right).toBeLessThanOrEqual(document.documentElement.clientWidth)
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull())
    },
}
