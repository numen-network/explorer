import type {StoryObj} from '@storybook/nextjs-vite'
import {setTokenAssets, tokenAssets} from '@/lib/assets'
import {CONFIG, type TokenProfile, type WellKnown} from '@/lib/config'

export const MOCK_TOKEN_LOGO =
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="%2364748b"/></svg>'

export interface NetworkConfigOverride {
    chainId?: number
    tokens?: Record<string, TokenProfile>
    accounts?: Record<string, WellKnown>
}

let restore: (() => void) | null = null

export function restoreNetworkConfig() {
    if (!restore) return
    const fn = restore
    restore = null
    fn()
}

function applyNetworkConfig({chainId = 32026, tokens = {}, accounts = {}}: NetworkConfigOverride) {
    const tokenEntries = Object.entries(tokens)
    const prevTokens = tokenEntries.length > 0 ? tokenAssets(chainId) : null
    if (prevTokens) {
        const nextTokens: Record<string, TokenProfile> = {...prevTokens}
        for (const [raw, profile] of tokenEntries) nextTokens[raw.toLowerCase()] = profile
        setTokenAssets(chainId, nextTokens)
    }

    const net = CONFIG.networks[chainId]
    const prevAccounts: [string, WellKnown | undefined][] = []
    if (net) {
        for (const [raw, info] of Object.entries(accounts)) {
            const key = raw.toLowerCase()
            prevAccounts.push([key, net.accounts[key]])
            net.accounts[key] = info
        }
    }

    restore = () => {
        if (prevTokens) setTokenAssets(chainId, prevTokens)
        if (net) {
            for (const [key, prev] of prevAccounts) {
                if (prev === undefined) delete net.accounts[key]
                else net.accounts[key] = prev
            }
        }
    }
}

export const networkConfigLoader = ({parameters}: {parameters: Record<string, unknown>}) => {
    restoreNetworkConfig()
    if (parameters.networkConfig) applyNetworkConfig(parameters.networkConfig as NetworkConfigOverride)
    return {}
}

export function withNetworkConfig<T extends StoryObj>(story: T, config: NetworkConfigOverride): T {
    return {...story, parameters: {...story.parameters, networkConfig: config}}
}
